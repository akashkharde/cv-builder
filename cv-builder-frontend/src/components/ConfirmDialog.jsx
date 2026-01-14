import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    Typography,
    Box,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { hideConfirmDialog } from '../Redux/slices/uiSlice';

const ConfirmDialog = () => {
    const dispatch = useDispatch();
    const { confirmDialog } = useSelector((state) => state.ui);
    const { open, title, message, onConfirm, confirmText, cancelText } = confirmDialog;

    const handleConfirm = () => {
        if (onConfirm) onConfirm();
        dispatch(hideConfirmDialog());
    };

    const handleCancel = () => {
        dispatch(hideConfirmDialog());
    };

    return (
        <Dialog
            open={open}
            onClose={handleCancel}
            PaperProps={{
                sx: {
                    borderRadius: 2,
                    padding: 1,
                    minWidth: '350px'
                }
            }}
        >
            <DialogTitle>
                <Box display="flex" alignItems="center" gap={1}>
                    <WarningAmberIcon color="warning" />
                    <Typography variant="h6" component="span" fontWeight="bold">
                        {title}
                    </Typography>
                </Box>
            </DialogTitle>
            <DialogContent>
                <Typography variant="body1" color="text.secondary">
                    {message}
                </Typography>
            </DialogContent>
            <DialogActions sx={{ padding: 2, gap: 1 }}>
                <Button
                    onClick={handleCancel}
                    variant="outlined"
                    color="inherit"
                    sx={{ borderRadius: 2, px: 3 }}
                >
                    {cancelText}
                </Button>
                <Button
                    onClick={handleConfirm}
                    variant="contained"
                    color="error"
                    sx={{ borderRadius: 2, px: 3, boxShadow: 3 }}
                >
                    {confirmText}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ConfirmDialog;
