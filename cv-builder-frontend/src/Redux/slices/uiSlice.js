import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    notification: {
        open: false,
        message: '',
        severity: 'info', // 'success' | 'info' | 'warning' | 'error'
    },
    confirmDialog: {
        open: false,
        title: '',
        message: '',
        confirmText: 'Yes',
        cancelText: 'No',
        onConfirm: null, // Note: We'll use a callback if possible, or just local state if preferred. 
        // To keep it serializable for Redux devtools, we'll use a local callback pattern in the component if we can.
    }
};

const uiSlice = createSlice({
    name: 'ui',
    initialState,
    reducers: {
        showNotification: (state, action) => {
            state.notification = {
                open: true,
                message: action.payload.message,
                severity: action.payload.severity || 'info',
            };
        },
        hideNotification: (state) => {
            state.notification.open = false;
        },
        showConfirmDialog: (state, action) => {
            state.confirmDialog = {
                ...state.confirmDialog,
                ...action.payload,
                open: true,
            };
        },
        hideConfirmDialog: (state) => {
            state.confirmDialog.open = false;
        },
    },
});

export const { showNotification, hideNotification, showConfirmDialog, hideConfirmDialog } = uiSlice.actions;

export default uiSlice.reducer;
