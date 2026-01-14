import React, { useState } from "react";
import {
    AppBar,
    Toolbar,
    Button,
    IconButton,
    Menu,
    MenuItem,
    Typography,
    Avatar,
    Stack,
    Divider,
    Box,
} from "@mui/material";

import AddIcon from "@mui/icons-material/Add";
import LogoutIcon from "@mui/icons-material/Logout";

import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { logoutUser } from "../Redux/features/auth/authThunks";
import { deleteCV } from "../Redux/features/cv/cvThunks";
import ConfirmDialog from "../components/ConfirmDialog";

const Navbar = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { user } = useSelector((state) => state.auth);
    const { isNewProgress, currentCV } = useSelector((state) => state.cv);

    const [anchorEl, setAnchorEl] = useState(null);
    const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
    const open = Boolean(anchorEl);

    const handleProfileClick = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleLogout = async () => {
        await dispatch(logoutUser());
        handleClose();
        navigate("/login");
    };

    const handleLogoClick = () => {
        if (isNewProgress) {
            setIsConfirmDialogOpen(true);
        } else {
            navigate("/");
        }
    };

    const handleConfirmLeave = async () => {
        if (currentCV) {
            await dispatch(deleteCV(currentCV._id || currentCV.id));
        }
        setIsConfirmDialogOpen(false);
        navigate("/");
    };

    return (
        <AppBar
            position="sticky"
            elevation={0}
            className="no-print border-b bg-white"
            sx={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
                color: "#fff",
            }}
        >
            <Toolbar className="max-w-[1440px] w-full mx-auto flex justify-between px-4 md:px-8">
                {/* Logo / Title */}
                <Typography
                    variant="h5"
                    className="cursor-pointer font-bold tracking-tight"
                    onClick={handleLogoClick}
                    sx={{ textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
                >
                    CV Builder
                </Typography>

                {/* Right actions */}
                <Stack direction="row" spacing={2} className="items-center">
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        className="hidden sm:flex"
                        onClick={() => navigate("/templates")}
                        sx={{
                            backgroundColor: 'rgba(255,255,255,0.1)',
                            '&:hover': { backgroundColor: 'rgba(255,255,255,0.2)' },
                            borderRadius: 2,
                            textTransform: 'none',
                            backdropFilter: 'blur(4px)'
                        }}
                    >
                        New CV
                    </Button>
                    <IconButton
                        color="inherit"
                        className="sm:hidden"
                        onClick={() => navigate("/templates")}
                    >
                        <AddIcon />
                    </IconButton>

                    <Divider orientation="vertical" flexItem sx={{ borderColor: 'rgba(255,255,255,0.1)', my: 1.5 }} />

                    {/* Profile avatar */}
                    <IconButton onClick={handleProfileClick} size="small">
                        <Avatar sx={{
                            bgcolor: '#fff',
                            color: '#1e3a8a',
                            fontWeight: 'bold',
                            border: '2px solid rgba(255,255,255,0.5)'
                        }}>
                            {user?.username?.charAt(0).toUpperCase() || "U"}
                        </Avatar>
                    </IconButton>

                    {/* Profile menu */}
                    <Menu
                        anchorEl={anchorEl}
                        open={open}
                        onClose={handleClose}
                        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                        transformOrigin={{ vertical: "top", horizontal: "right" }}
                        PaperProps={{
                            elevation: 3,
                            sx: { borderRadius: 2, minWidth: 180, mt: 1.5 }
                        }}
                    >
                        <Box className="px-4 py-2 border-b">
                            <Typography variant="subtitle2" className="font-bold">
                                {user?.username}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                                {user?.email}
                            </Typography>
                        </Box>

                        <MenuItem onClick={handleLogout} sx={{ py: 1.5 }}>
                            <LogoutIcon fontSize="small" className="mr-2 text-gray-500" />
                            <Typography variant="body2" className="font-medium">Logout</Typography>
                        </MenuItem>
                    </Menu>
                </Stack>
            </Toolbar>
            <ConfirmDialog
                open={isConfirmDialogOpen}
                title="Lose data?"
                message="You will lose your unsaved data. Are you sure you want to leave?"
                onConfirm={handleConfirmLeave}
                onCancel={() => setIsConfirmDialogOpen(false)}
                confirmText="Yes, Discard"
                cancelText="No, Keep Editing"
            />
        </AppBar>
    );
};

export default Navbar;
