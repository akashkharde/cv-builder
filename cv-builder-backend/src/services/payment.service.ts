/**
 * Payment service - Business logic for payment operations
 */

import Razorpay from 'razorpay';
import crypto from 'crypto';
import { IPayment } from '../models/Payment';
import { PaymentRepository } from '../repositories/payment.repository';
import { PaginationParams, PaginatedResponse } from '../types';
import logger from '../utils/logger';
import { User } from '../models/User';

const paymentRepository = new PaymentRepository();

// Initialize Razorpay with keys from environment variables
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || '',
  key_secret: process.env.RAZORPAY_KEY_SECRET || '',
});

/**
 * Payment service class
 */
export class PaymentService {
  /**
   * Get payment history for user
   * @param userId - User ID
   * @param params - Pagination parameters
   * @returns Paginated payments
   */
  async getPaymentHistory(userId: string, params: PaginationParams): Promise<PaginatedResponse<IPayment>> {
    return paymentRepository.findByUserId(userId, params);
  }

  /**
   * Create Razorpay Order
   * @param userId - User ID
   * @param paymentData - Payment data
   * @returns Order details
   */
  async createPaymentIntent(userId: string, paymentData: {
    amountCents: number;
    currency: string;
    cvId: string;
    purpose: string;
  }): Promise<{ orderId: string; amount: number; currency: string; keyId: string }> {
    try {
      // Create Razorpay Order
      // Razorpay expects amount in paise (1 INR = 100 paise)
      const options = {
        amount: paymentData.amountCents,
        currency: paymentData.currency.toUpperCase(),
        receipt: `receipt_${Date.now()}`,
        notes: {
          userId,
          cvId: paymentData.cvId,
          purpose: paymentData.purpose,
        },
      };

      const order = await razorpay.orders.create(options);

      // Create pending payment record in our DB
      await paymentRepository.create({
        userId: userId as unknown as IPayment['userId'],
        cvId: paymentData.cvId as unknown as IPayment['cvId'],
        amountCents: paymentData.amountCents,
        currency: paymentData.currency,
        providerPaymentId: order.id,
        status: 'pending',
        metadata: {
          orderId: order.id,
          receipt: order.receipt,
        },
      });

      return {
        orderId: order.id,
        amount: order.amount as number,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID || '',
      };
    } catch (error) {
      logger.error('Error creating Razorpay order', { error, userId });
      throw error;
    }
  }

  /**
   * Handle Razorpay webhook
   * @param body - Webhook request body
   * @param signature - Razorpay signature header
   */
  async handleWebhook(body: any, signature: string): Promise<void> {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

    // Verify webhook signature
    // Razorpay sends the signature based on the RAW request body
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(body instanceof Buffer ? body : JSON.stringify(body))
      .digest('hex');

    if (expectedSignature !== signature) {
      // For development/testing: log the expected signature to help user test with Postman
      if (process.env.NODE_ENV !== 'production') {
        logger.debug('Signature mismatch', {
          received: signature,
          expected: expectedSignature,
          secretSet: !!secret
        });
      }
      logger.error('Razorpay webhook signature verification failed');
      throw new Error('Invalid signature');
    }

    // If body is a Buffer, parse it to JSON for processing
    const eventData = body instanceof Buffer ? JSON.parse(body.toString()) : body;
    const event = eventData.event;
    const payload = eventData.payload;

    // Handle the event
    switch (event) {
      case 'payment.captured': {
        const payment = payload.payment.entity;
        const orderId = payment.order_id;
        const { userId } = payment.notes || {};

        // Update payment record in our DB
        await paymentRepository.updateByProviderPaymentId(orderId, {
          status: 'succeeded',
          metadata: {
            razorpayPaymentId: payment.id,
            razorpayOrderId: orderId,
            method: payment.method,
            email: payment.email,
          },
        });

        // Grant lifetime access to the user
        if (userId) {
          await User.findByIdAndUpdate(userId, { hasLifetimeAccess: true });
          logger.info(`Lifetime access granted to user ${userId} via Razorpay`);
        }
        break;
      }
      case 'payment.failed': {
        const payment = payload.payment.entity;
        const orderId = payment.order_id;
        await paymentRepository.updateByProviderPaymentId(orderId, {
          status: 'failed',
        });
        logger.warn(`Razorpay payment failed for order ${orderId}`);
        break;
      }
      default:
        logger.info(`Unhandled Razorpay event: ${event}`);
    }
  }

  /**
   * Verify Razorpay Payment
   * @param userId - User ID
   * @param verificationData - Verification data from frontend
   * @returns Verification result
   */
  async verifyPayment(userId: string, verificationData: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<{ success: boolean }> {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = verificationData;
      const secret = process.env.RAZORPAY_KEY_SECRET || '';

      // Verify signature
      const body = razorpay_order_id + '|' + razorpay_payment_id;
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(body)
        .digest('hex');

      if (expectedSignature !== razorpay_signature) {
        logger.error('Signature verification failed for payment', { userId, razorpay_order_id });
        throw new Error('Invalid payment signature');
      }

      // Update payment record in our DB
      await paymentRepository.updateByProviderPaymentId(razorpay_order_id, {
        status: 'succeeded',
        metadata: {
          razorpayPaymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          verified: true,
        },
      });

      // Grant lifetime access to the user
      await User.findByIdAndUpdate(userId, { hasLifetimeAccess: true });
      logger.info(`Lifetime access granted to user ${userId} after manual verification`);

      return { success: true };
    } catch (error) {
      logger.error('Error verifying payment', { error, userId });
      throw error;
    }
  }
}

