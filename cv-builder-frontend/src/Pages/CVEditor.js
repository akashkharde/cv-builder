// src/Pages/CVEditor.jsx
import React, { useEffect, useState, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
    Typography,
    CircularProgress,
    Paper,
    TextField,
    Button,
    Accordion,
    AccordionSummary,
    AccordionDetails,
    IconButton,
    Box,
    Stack,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SaveIcon from "@mui/icons-material/Save";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import Navbar from "./Navbar";
import { useDispatch, useSelector } from "react-redux";
import { fetchCVById, updateCV, autosaveCV, deleteCV } from "../Redux/features/cv/cvThunks";
import { resetCurrentCV, setIsNewProgress } from "../Redux/slices/cvSlice";
import { showNotification, showConfirmDialog } from "../Redux/slices/uiSlice";
import debounce from "lodash/debounce";
import ModernCVRenderer from "../components/ModernCVRenderer";

/**
 * Helper: extract a safe string from possible date shapes
 */
const extractDateString = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number") return value.toString();
    if (typeof value === "object") {
        if (typeof value.date === "string") return value.date;
        if (typeof value.$date === "string") return value.$date;
    }
    return "";
};


const emptyCV = {
    title: "",
    data: {
        basicDetails: {},
        education: [{ institution: "", degreeName: "", endDate: "" }],
        experience: [{ organizationName: "", position: "", duration: "" }],
        projects: [{ projectTitle: "", technologies: "", duration: "", description: "" }],
        skills: [{ skillName: "" }],
        socialProfiles: [{ platformName: "", profileLink: "" }],
    },
};

const CVEditor = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { currentCV, loading, saveStatus } = useSelector((state) => state.cv);
    const { user } = useSelector((state) => state.auth);
    const [formData, setFormData] = useState(null);
    const [expanded, setExpanded] = useState("basicDetails");
    const [validationErrors, setValidationErrors] = useState({}); // { "basicDetails.name": "Required", "education.0.institution": "Required" }
    const prevFormData = useRef(null);

    // Create debounced autosave only once
    const debouncedAutosave = useMemo(() => {
        return debounce((cvId, data) => {
            dispatch(autosaveCV({ id: cvId, data }));
        }, 1000);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch]);

    useEffect(() => {
        if (id) {
            dispatch(fetchCVById(id));
        }
        return () => {
            // cleanup
            debouncedAutosave.cancel();
            dispatch(resetCurrentCV());
            setFormData(null);
        };
    }, [dispatch, id, debouncedAutosave]);

    // Initialize/Sync Form Data
    useEffect(() => {
        // Helper to format initial data
        const formatInitialData = (cv) => {
            let data = cv.data || {};

            // Fix corrupted nested data if present
            if (data.data) {
                console.log("Fixing corrupted nested data in frontend for CV:", cv._id);
                data = data.data;
            }

            // Helper to join arrays back to strings for editing
            const safeJoin = (val) => {
                if (Array.isArray(val)) return val.join(", ");
                return val || "";
            };

            return {
                title: cv.title || "",
                data: {
                    basicDetails: data.basicDetails || {},
                    education: (data.education || []).map(edu => ({
                        ...edu,
                        endDate: extractDateString(edu.endDate)
                    })),
                    experience: (data.experience || []).map(exp => ({
                        ...exp,
                        duration: exp.duration || "",
                        technologies: safeJoin(exp.technologies)
                    })),
                    projects: (data.projects || []).map(p => ({
                        ...p,
                        projectTitle: p.projectTitle || p.title || "",
                        duration: p.duration || "",
                        technologies: safeJoin(p.technologies)
                    })),
                    skills: Array.isArray(data.skills) ? data.skills : [],
                    socialProfiles: Array.isArray(data.socialProfiles) ? data.socialProfiles : [],
                },
            };
        };

        if (!formData) {
            // Initialize from Redux Store (after fetch)
            if (currentCV) {
                const initialData = formatInitialData(currentCV);
                setFormData(initialData);
                prevFormData.current = initialData;
            } else if (!id) {
                // New CV
                setFormData(emptyCV);
                prevFormData.current = emptyCV;
            }
        }
    }, [currentCV, formData, id]);

    // Autosave effect
    useEffect(() => {
        if (!formData || !id || !prevFormData.current) return;

        // crude shallow compare by reference: avoid autosave on mount
        if (prevFormData.current !== formData) {
            // Prepare data before saving (convert strings to arrays where needed)
            const dataToSave = prepareDataForSave(formData.data);
            debouncedAutosave(id, { title: formData.title, data: dataToSave });
            prevFormData.current = formData;
        }
    }, [formData, id, debouncedAutosave]);

    // Warn on refresh/close if saving
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            // If we are saving or have an error, warn the user
            if (saveStatus === 'saving' || saveStatus === 'error') {
                e.preventDefault();
                e.returnValue = ''; // Chrome requires returnValue to be set
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [saveStatus]);

    const prepareDataForSave = (data) => {
        if (!data) return {};
        const safeSplit = (val) => {
            if (Array.isArray(val)) return val;
            if (typeof val === 'string') return val.split(',').map(s => s.trim()).filter(Boolean);
            return [];
        };

        const normalizeUrl = (url) => {
            if (!url) return url;
            const trimmed = url.trim();
            if (!trimmed) return "";
            if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("mailto:") || trimmed.startsWith("tel:")) {
                return trimmed;
            }
            return `https://${trimmed}`;
        };

        return {
            ...data,
            basicDetails: {
                ...data.basicDetails,
                image: normalizeUrl(data.basicDetails?.image)
            },
            projects: (data.projects || []).map(p => ({
                ...p,
                projectTitle: p.projectTitle, // backend expects projectTitle
                technologies: safeSplit(p.technologies)
            })),
            experience: (data.experience || []).map(e => ({
                ...e,
                duration: e.duration || "",
                technologies: safeSplit(e.technologies)
            })),
            socialProfiles: (data.socialProfiles || []).map(sp => ({
                ...sp,
                profileLink: normalizeUrl(sp.profileLink)
            }))
        };
    };

    const validateForm = () => {
        const errors = {};
        let isValid = true;
        const data = formData.data;

        // Title
        if (!formData.title.trim()) {
            errors["title"] = "Title is required";
            isValid = false;
        }

        const fieldLabels = {
            "basicDetails.name": "Full Name",
            "basicDetails.email": "Email",
            "basicDetails.phone": "Phone",
            "basicDetails.introductoryParagraph": "Professional Summary",
            "institution": "Institution",
            "degreeName": "Degree",
            "endDate": "Year / End Date",
            "organizationName": "Company / Organization",
            "position": "Position",
            "duration": "Duration",
            "projectTitle": "Project Title",
            "technologies": "Technologies",
            "description": "Project Description",
            "skillName": "Skill Name",
            "platformName": "Platform",
            "profileLink": "Profile Link"
        };

        // Basic Details - Required
        const basic = data.basicDetails;
        if (!basic.name?.trim()) errors["basicDetails.name"] = `${fieldLabels["basicDetails.name"]} is required.`;
        if (!basic.email?.trim()) errors["basicDetails.email"] = `${fieldLabels["basicDetails.email"]} is required.`;
        if (!basic.phone?.trim()) errors["basicDetails.phone"] = `${fieldLabels["basicDetails.phone"]} is required.`;
        if (!basic.introductoryParagraph?.trim()) errors["basicDetails.introductoryParagraph"] = `${fieldLabels["basicDetails.introductoryParagraph"]} is required.`;

        const validateArray = (section, fields, sectionLabel) => {
            const items = data[section] || [];

            if (items.length === 0) {
                errors[`${section}.empty`] = `${sectionLabel} section is required.`;
                return;
            }

            items.forEach((item, index) => {
                fields.forEach(field => {
                    const val = item[field];
                    if (!val || (typeof val === 'string' && !val.trim())) {
                        const label = fieldLabels[field] || field;
                        errors[`${section}.${index}.${field}`] = `${label} is required.`;
                    } else if (field === "endDate") {
                        if (!/^\d{4}$/.test(val)) {
                            errors[`${section}.${index}.${field}`] = `${fieldLabels[field]} must be a valid 4-digit year (e.g., 2024).`;
                        }
                    } else if (field === "duration") {
                        if (!/\d/.test(val)) {
                            errors[`${section}.${index}.${field}`] = `${fieldLabels[field]} must contain numeric values (e.g., 2024 or 2 years).`;
                        }
                    }
                });
            });
        };

        validateArray("education", ["institution", "degreeName", "endDate"], "Education");
        validateArray("experience", ["organizationName", "position", "duration"], "Experience");
        validateArray("projects", ["projectTitle", "technologies", "duration", "description"], "Projects");
        validateArray("skills", ["skillName"], "Skills");
        validateArray("socialProfiles", ["platformName", "profileLink"], "Social Profiles");

        if (Object.keys(errors).length > 0) isValid = false;

        setValidationErrors(errors);
        return { isValid, errors };
    };

    // Handlers
    const handleBasicChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            data: {
                ...prev.data,
                basicDetails: {
                    ...prev.data.basicDetails,
                    [name]: value,
                },
            },
        }));
    };

    const handleArrayChange = (section, index, field, value) => {
        setFormData((prev) => {
            const arr = Array.isArray(prev.data[section]) ? [...prev.data[section]] : [];
            arr[index] = { ...(arr[index] || {}), [field]: value };
            return {
                ...prev,
                data: {
                    ...prev.data,
                    [section]: arr,
                },
            };
        });
    };

    const handleAddItem = (section, initialItem) => {
        setFormData((prev) => ({
            ...prev,
            data: {
                ...prev.data,
                [section]: [...(prev.data[section] || []), initialItem],
            },
        }));
        setExpanded(section);
    };

    const handleRemoveItem = (section, index) => {
        setFormData((prev) => {
            const arr = [...(prev.data[section] || [])];
            arr.splice(index, 1);
            return {
                ...prev,
                data: {
                    ...prev.data,
                    [section]: arr,
                },
            };
        });
    };

    const handleSave = async () => {
        if (!formData) return;

        const { isValid, errors } = validateForm();
        if (!isValid) {
            dispatch(showNotification({ message: "Please fill in all required fields.", severity: 'warning' }));

            // Auto-focus logic
            const firstErrorKey = Object.keys(errors)[0];
            if (firstErrorKey) {
                const parts = firstErrorKey.split('.');
                const section = parts[0];

                // If section is empty, add an initial item first
                if (parts[1] === 'empty') {
                    const sectionInitialItems = {
                        education: { institution: "", degreeName: "", endDate: "" },
                        experience: { organizationName: "", position: "", duration: "" },
                        projects: { projectTitle: "", technologies: "", duration: "", description: "" },
                        skills: { skillName: "" },
                        socialProfiles: { platformName: "", profileLink: "" }
                    };
                    handleAddItem(section, sectionInitialItems[section]);

                    // Focus the first field after addition
                    setTimeout(() => {
                        const fieldsMap = {
                            education: 'institution',
                            experience: 'organizationName',
                            projects: 'projectTitle',
                            skills: 'skillName',
                            socialProfiles: 'platformName'
                        };
                        const targetId = `${section}.0.${fieldsMap[section]}`;
                        const element = document.getElementById(targetId);
                        if (element) {
                            element.focus();
                            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                    }, 200);
                } else {
                    // Expand accordion if needed
                    if (['education', 'experience', 'projects', 'skills', 'socialProfiles'].includes(section)) {
                        setExpanded(section);
                    }

                    // Focus element after a short delay for accordion expansion
                    setTimeout(() => {
                        const element = document.getElementById(firstErrorKey);
                        if (element) {
                            element.focus();
                            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                    }, 150);
                }
            }
            return;
        }

        debouncedAutosave.cancel(); // cancel pending auto save to avoid duplicate

        const dataToSave = prepareDataForSave(formData.data);
        try {
            await dispatch(
                updateCV({
                    id,
                    data: {
                        title: formData.title,
                        data: dataToSave,
                    },
                })
            ).unwrap();

            // Redirect to dashboard on success
            navigate("/");
        } catch (error) {
            console.error("Failed to save CV:", error);
            // Error is already handled by Redux state/UI via saveStatus
        }
    };

    /**
     * Cancel changes and redirect to dashboard.
     */
    const handleCancel = () => {
        dispatch(setIsNewProgress(false));
        navigate("/");
    };

    /**
     * Handle CV deletion with confirmation.
     */
    const handleDelete = () => {
        if (!id || id === "new") return;

        dispatch(showConfirmDialog({
            title: "Delete CV",
            message: "Are you sure you want to delete this CV? This action cannot be undone.",
            confirmText: "Delete",
            onConfirm: async () => {
                try {
                    await dispatch(deleteCV(id)).unwrap();
                    dispatch(showNotification({ message: "CV deleted successfully", severity: "success" }));
                    navigate("/");
                } catch (error) {
                    dispatch(showNotification({
                        message: "Failed to delete CV: " + (error || "Unknown error"),
                        severity: "error"
                    }));
                }
            }
        }));
    };

    const handleAccordionChange = (panel) => (event, isExpanded) => {
        setExpanded(isExpanded ? panel : false);
    };

    if (loading || !formData) {
        return (
            <>
                <Navbar />
                <div className="min-h-screen flex items-center justify-center bg-gray-100">
                    <CircularProgress />
                </div>
            </>
        );
    }

    return (
        <>
            <Navbar />
            <Box className="bg-gray-100 min-h-screen">
                {/* Header area - Modern & Sticky */}
                <Paper
                    elevation={0}
                    className="p-4 border-b md:sticky md:top-0 z-20 bg-white"
                >
                    <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                        <Stack direction="row" spacing={2} className="flex-grow items-center">
                            <Box className="flex-grow max-w-md">
                                <TextField
                                    variant="standard"
                                    value={formData.title}
                                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                    placeholder="CV Title (e.g., Software Engineer CV)"
                                    fullWidth
                                    error={!!validationErrors.title}
                                    helperText={validationErrors.title}
                                    InputProps={{
                                        disableUnderline: true,
                                        style: { fontSize: "1.5rem", fontWeight: 700, color: '#1a202c' }
                                    }}
                                />
                                <Box className="flex items-center gap-2 mt-1">
                                    <Box
                                        className={`w-2 h-2 rounded-full ${saveStatus === 'saving' ? 'bg-yellow-400 animate-pulse' :
                                            saveStatus === 'saved' ? 'bg-green-500' : 'bg-gray-300'
                                            }`}
                                    />
                                    <Typography variant="caption" color="textSecondary" className="font-medium">
                                        {saveStatus === "saving" ? "Saving changes..." :
                                            saveStatus === "saved" ? "All changes saved" :
                                                saveStatus === "error" ? "Error saving" : "Ready to save"}
                                    </Typography>
                                </Box>
                            </Box>
                        </Stack>

                        <Stack direction="row" spacing={1.5}>
                            {id && id !== "new" && (
                                <>
                                    <Button
                                        variant="outlined"
                                        color="error"
                                        startIcon={<DeleteIcon />}
                                        onClick={handleDelete}
                                        sx={{ borderRadius: 2, textTransform: 'none', px: 3 }}
                                    >
                                        Delete CV
                                    </Button>
                                </>
                            )}
                            <Button
                                variant="outlined"
                                color="primary"
                                onClick={() => {
                                    if (currentCV) {
                                        setFormData({
                                            title: currentCV.title || "",
                                            data: {
                                                basicDetails: currentCV.data?.basicDetails || {},
                                                education: (currentCV.data?.education?.length > 0) ? currentCV.data.education : [{ institution: "", degreeName: "", endDate: "" }],
                                                experience: (currentCV.data?.experience?.length > 0) ? currentCV.data.experience : [{ organizationName: "", position: "", duration: "" }],
                                                projects: (currentCV.data?.projects?.length > 0) ? currentCV.data.projects : [{ projectTitle: "", technologies: "", duration: "", description: "" }],
                                                skills: (currentCV.data?.skills?.length > 0) ? currentCV.data.skills : [{ skillName: "" }],
                                                socialProfiles: (currentCV.data?.socialProfiles?.length > 0) ? currentCV.data.socialProfiles : [{ platformName: "", profileLink: "" }],
                                            },
                                        });
                                    } else {
                                        setFormData(emptyCV);
                                    }
                                }}
                                sx={{ borderRadius: 2, textTransform: 'none', px: 3 }}
                            >
                                Reset
                            </Button>
                            <Button
                                variant="contained"
                                startIcon={<SaveIcon />}
                                onClick={handleSave}
                                color="primary"
                                disabled={saveStatus === "saving"}
                                sx={{ borderRadius: 2, textTransform: 'none', px: 4, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                            >
                                Save CV
                            </Button>
                        </Stack>
                    </div>
                </Paper>

                <div className="max-w-[1600px] mx-auto p-4 md:p-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        {/* Editor column - Always on Left on Desktop */}
                        <div className="lg:col-span-6 xl:col-span-6">
                            <div className="flex flex-col gap-6">
                                {/* Basic Details - Permanent Section (No Accordion for better focus) */}
                                <div className="border rounded-xl p-6 bg-white overflow-hidden shadow-sm">
                                    <h6 className="text-lg font-bold text-gray-800 mb-6 border-b pb-2">Basic Details</h6>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                        <div>
                                            <TextField
                                                fullWidth
                                                id="basicDetails.name"
                                                label="Full Name"
                                                name="name"
                                                variant="outlined"
                                                value={formData.data.basicDetails.name || ""}
                                                onChange={handleBasicChange}
                                                error={!!validationErrors["basicDetails.name"]}
                                                helperText={validationErrors["basicDetails.name"]}
                                            />
                                        </div>
                                        <div>
                                            <TextField
                                                fullWidth
                                                id="basicDetails.email"
                                                label="Email"
                                                name="email"
                                                variant="outlined"
                                                value={formData.data.basicDetails.email || ""}
                                                onChange={handleBasicChange}
                                                error={!!validationErrors["basicDetails.email"]}
                                                helperText={validationErrors["basicDetails.email"]}
                                            />
                                        </div>
                                        <div>
                                            <TextField
                                                fullWidth
                                                id="basicDetails.phone"
                                                label="Phone"
                                                name="phone"
                                                variant="outlined"
                                                value={formData.data.basicDetails.phone || ""}
                                                onChange={handleBasicChange}
                                                error={!!validationErrors["basicDetails.phone"]}
                                                helperText={validationErrors["basicDetails.phone"]}
                                            />
                                        </div>
                                        <div className="md:col-span-3">
                                            <TextField
                                                fullWidth
                                                multiline
                                                rows={4}
                                                id="basicDetails.introductoryParagraph"
                                                label="Professional Summary"
                                                name="introductoryParagraph"
                                                variant="outlined"
                                                value={formData.data.basicDetails.introductoryParagraph || ""}
                                                onChange={handleBasicChange}
                                                error={!!validationErrors["basicDetails.introductoryParagraph"]}
                                                helperText={validationErrors["basicDetails.introductoryParagraph"]}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Education */}
                                <Accordion
                                    elevation={0}
                                    className="border rounded-lg overflow-hidden"
                                    expanded={expanded === "education"}
                                    onChange={handleAccordionChange("education")}
                                >
                                    <AccordionSummary
                                        expandIcon={<ExpandMoreIcon />}
                                        className="bg-gray-50 hover:bg-gray-100 transition-colors"
                                    >
                                        <Typography variant="subtitle1" className="font-bold text-gray-800">Education</Typography>
                                    </AccordionSummary>
                                    <AccordionDetails className="p-6">
                                        {(formData.data.education || []).map((edu, index) => (
                                            <div key={index} className="mb-6 p-4 border rounded bg-white shadow-sm">
                                                <div className="flex justify-between items-center mb-4 pb-2 border-b">
                                                    <Typography variant="subtitle2" className="text-gray-500 font-medium">
                                                        Education Item #{index + 1}
                                                    </Typography>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => handleRemoveItem("education", index)}
                                                        className="text-gray-400 hover:text-red-600"
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="md:col-span-2">
                                                        <TextField
                                                            fullWidth
                                                            id={`education.${index}.institution`}
                                                            label="Institution"
                                                            value={edu.institution || ""}
                                                            onChange={(e) => handleArrayChange("education", index, "institution", e.target.value)}
                                                            error={!!validationErrors[`education.${index}.institution`]}
                                                            helperText={validationErrors[`education.${index}.institution`]}
                                                        />
                                                    </div>

                                                    <div>
                                                        <TextField
                                                            fullWidth
                                                            id={`education.${index}.degreeName`}
                                                            label="Degree"
                                                            value={edu.degreeName || ""}
                                                            onChange={(e) => handleArrayChange("education", index, "degreeName", e.target.value)}
                                                            error={!!validationErrors[`education.${index}.degreeName`]}
                                                            helperText={validationErrors[`education.${index}.degreeName`]}
                                                        />
                                                    </div>

                                                    <div>
                                                        <TextField
                                                            fullWidth
                                                            id={`education.${index}.endDate`}
                                                            label="Year / End Date"
                                                            value={edu.endDate || ""}
                                                            onChange={(e) => handleArrayChange("education", index, "endDate", e.target.value)}
                                                            error={!!validationErrors[`education.${index}.endDate`]}
                                                            helperText={validationErrors[`education.${index}.endDate`]}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        <Button startIcon={<AddIcon />} onClick={() => handleAddItem("education", { institution: "", degreeName: "", endDate: "" })}>
                                            Add Education
                                        </Button>
                                    </AccordionDetails>
                                </Accordion>

                                {/* Experience */}
                                <Accordion
                                    elevation={0}
                                    className="border rounded-lg overflow-hidden"
                                    expanded={expanded === "experience"}
                                    onChange={handleAccordionChange("experience")}
                                >
                                    <AccordionSummary
                                        expandIcon={<ExpandMoreIcon />}
                                        className="bg-gray-50 hover:bg-gray-100 transition-colors"
                                    >
                                        <Typography variant="subtitle1" className="font-bold text-gray-800">Experience</Typography>
                                    </AccordionSummary>
                                    <AccordionDetails className="p-6">
                                        {(formData.data.experience || []).map((exp, index) => {
                                            return (
                                                <div key={index} className="mb-6 p-4 border rounded bg-white shadow-sm">
                                                    <div className="flex justify-between items-center mb-4 pb-2 border-b">
                                                        <Typography variant="subtitle2" className="text-gray-500 font-medium">
                                                            Experience Item #{index + 1}
                                                        </Typography>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleRemoveItem("experience", index)}
                                                            className="text-gray-400 hover:text-red-600"
                                                        >
                                                            <DeleteIcon fontSize="small" />
                                                        </IconButton>
                                                    </div>

                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        <div className="md:col-span-2">
                                                            <TextField
                                                                fullWidth
                                                                id={`experience.${index}.organizationName`}
                                                                label="Company / Organization"
                                                                value={exp.organizationName || ""}
                                                                onChange={(e) => handleArrayChange("experience", index, "organizationName", e.target.value)}
                                                                error={!!validationErrors[`experience.${index}.organizationName`]}
                                                                helperText={validationErrors[`experience.${index}.organizationName`]}
                                                            />
                                                        </div>

                                                        <div>
                                                            <TextField
                                                                fullWidth
                                                                id={`experience.${index}.position`}
                                                                label="Position"
                                                                value={exp.position || ""}
                                                                onChange={(e) => handleArrayChange("experience", index, "position", e.target.value)}
                                                                error={!!validationErrors[`experience.${index}.position`]}
                                                                helperText={validationErrors[`experience.${index}.position`]}
                                                            />
                                                        </div>

                                                        <div>
                                                            <TextField
                                                                fullWidth
                                                                id={`experience.${index}.duration`}
                                                                label="Duration"
                                                                value={exp.duration || ""}
                                                                onChange={(e) => handleArrayChange("experience", index, "duration", e.target.value)}
                                                                error={!!validationErrors[`experience.${index}.duration`]}
                                                                helperText={validationErrors[`experience.${index}.duration`]}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        })}

                                        <Button startIcon={<AddIcon />} onClick={() => handleAddItem("experience", { organizationName: "", position: "", duration: "" })}>
                                            Add Experience
                                        </Button>
                                    </AccordionDetails>
                                </Accordion>

                                {/* Projects (NEW) */}
                                <Accordion
                                    elevation={0}
                                    className="border rounded-lg overflow-hidden"
                                    expanded={expanded === "projects"}
                                    onChange={handleAccordionChange("projects")}
                                >
                                    <AccordionSummary
                                        expandIcon={<ExpandMoreIcon />}
                                        className="bg-gray-50 hover:bg-gray-100 transition-colors"
                                    >
                                        <Typography variant="subtitle1" className="font-bold text-gray-800">Projects</Typography>
                                    </AccordionSummary>
                                    <AccordionDetails className="p-6">
                                        {(formData.data.projects || []).map((project, index) => {
                                            return (
                                                <div key={index} className="mb-6 p-4 border rounded bg-white shadow-sm">
                                                    <div className="flex justify-between items-center mb-4 pb-2 border-b">
                                                        <Typography variant="subtitle2" className="text-gray-500 font-medium">
                                                            Project Item #{index + 1}
                                                        </Typography>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleRemoveItem("projects", index)}
                                                            className="text-gray-400 hover:text-red-600"
                                                        >
                                                            <DeleteIcon fontSize="small" />
                                                        </IconButton>
                                                    </div>

                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        <div className="md:col-span-2">
                                                            <TextField
                                                                fullWidth
                                                                id={`projects.${index}.projectTitle`}
                                                                label="Project Title"
                                                                value={project.projectTitle || ""}
                                                                onChange={(e) => handleArrayChange("projects", index, "projectTitle", e.target.value)}
                                                                error={!!validationErrors[`projects.${index}.projectTitle`]}
                                                                helperText={validationErrors[`projects.${index}.projectTitle`]}
                                                            />
                                                        </div>

                                                        <div>
                                                            <TextField
                                                                fullWidth
                                                                id={`projects.${index}.technologies`}
                                                                label="Technologies (comma separated)"
                                                                value={project.technologies || ""}
                                                                onChange={(e) => handleArrayChange("projects", index, "technologies", e.target.value)}
                                                                error={!!validationErrors[`projects.${index}.technologies`]}
                                                                helperText={validationErrors[`projects.${index}.technologies`]}
                                                            />
                                                        </div>

                                                        <div>
                                                            <TextField
                                                                fullWidth
                                                                id={`projects.${index}.duration`}
                                                                label="Duration"
                                                                value={project.duration || ""}
                                                                onChange={(e) => handleArrayChange("projects", index, "duration", e.target.value)}
                                                                error={!!validationErrors[`projects.${index}.duration`]}
                                                                helperText={validationErrors[`projects.${index}.duration`]}
                                                            />
                                                        </div>

                                                        <div className="md:col-span-2">
                                                            <TextField
                                                                fullWidth
                                                                id={`projects.${index}.description`}
                                                                multiline
                                                                rows={3}
                                                                label="Project Description"
                                                                value={project.description || ""}
                                                                onChange={(e) => handleArrayChange("projects", index, "description", e.target.value)}
                                                                error={!!validationErrors[`projects.${index}.description`]}
                                                                helperText={validationErrors[`projects.${index}.description`]}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        })}

                                        <Button
                                            startIcon={<AddIcon />}
                                            onClick={() =>
                                                handleAddItem("projects", { projectTitle: "", technologies: "", duration: "", description: "" })
                                            }
                                        >
                                            Add Project
                                        </Button>
                                    </AccordionDetails>
                                </Accordion>

                                {/* Skills */}
                                <Accordion
                                    elevation={0}
                                    className="border rounded-lg overflow-hidden"
                                    expanded={expanded === "skills"}
                                    onChange={handleAccordionChange("skills")}
                                >
                                    <AccordionSummary
                                        expandIcon={<ExpandMoreIcon />}
                                        className="bg-gray-50 hover:bg-gray-100 transition-colors"
                                    >
                                        <Typography variant="subtitle1" className="font-bold text-gray-800">Skills</Typography>
                                    </AccordionSummary>
                                    <AccordionDetails className="p-6">
                                        {(formData.data.skills || []).map((skill, index) => (
                                            <div key={index} className="flex gap-2 mb-2 items-center">
                                                <TextField
                                                    fullWidth
                                                    id={`skills.${index}.skillName`}
                                                    label="Skill Name"
                                                    value={skill.skillName || ""}
                                                    onChange={(e) => handleArrayChange("skills", index, "skillName", e.target.value)}
                                                    error={!!validationErrors[`skills.${index}.skillName`]}
                                                    helperText={validationErrors[`skills.${index}.skillName`]}
                                                />
                                                <IconButton onClick={() => handleRemoveItem("skills", index)}>
                                                    <DeleteIcon />
                                                </IconButton>
                                            </div>
                                        ))}
                                        <Button startIcon={<AddIcon />} onClick={() => handleAddItem("skills", { skillName: "" })}>
                                            Add Skill
                                        </Button>
                                    </AccordionDetails>
                                </Accordion>

                                {/* Social Profiles (NEW via Requirement) */}
                                <Accordion
                                    elevation={0}
                                    className="border rounded-lg overflow-hidden"
                                    expanded={expanded === "socialProfiles"}
                                    onChange={handleAccordionChange("socialProfiles")}
                                >
                                    <AccordionSummary
                                        expandIcon={<ExpandMoreIcon />}
                                        className="bg-gray-50 hover:bg-gray-100 transition-colors"
                                    >
                                        <Typography variant="subtitle1" className="font-bold text-gray-800">Social Profiles</Typography>
                                    </AccordionSummary>
                                    <AccordionDetails className="p-6">
                                        {(formData.data.socialProfiles || []).map((profile, index) => (
                                            <div key={index} className="flex flex-col sm:flex-row gap-4 mb-4 p-4 border rounded relative bg-white">
                                                <IconButton
                                                    size="small"
                                                    className="absolute top-2 right-2 sm:static sm:order-last"
                                                    onClick={() => handleRemoveItem("socialProfiles", index)}
                                                >
                                                    <DeleteIcon />
                                                </IconButton>
                                                <TextField
                                                    fullWidth
                                                    id={`socialProfiles.${index}.platformName`}
                                                    label="Platform (e.g. LinkedIn)"
                                                    value={profile.platformName || ""}
                                                    onChange={(e) => handleArrayChange("socialProfiles", index, "platformName", e.target.value)}
                                                    error={!!validationErrors[`socialProfiles.${index}.platformName`]}
                                                    helperText={validationErrors[`socialProfiles.${index}.platformName`]}
                                                />
                                                <TextField
                                                    fullWidth
                                                    id={`socialProfiles.${index}.profileLink`}
                                                    label="Profile Link"
                                                    value={profile.profileLink || ""}
                                                    onChange={(e) => handleArrayChange("socialProfiles", index, "profileLink", e.target.value)}
                                                    error={!!validationErrors[`socialProfiles.${index}.profileLink`]}
                                                    helperText={validationErrors[`socialProfiles.${index}.profileLink`]}
                                                />
                                            </div>
                                        ))}
                                        <Button startIcon={<AddIcon />} onClick={() => handleAddItem("socialProfiles", { platformName: "", profileLink: "" })}>
                                            Add Social Profile
                                        </Button>
                                    </AccordionDetails>
                                </Accordion>
                            </div>
                        </div>

                        {/* Preview column - Fixed on Right on Desktop */}
                        <div className="lg:col-span-6 xl:col-span-6">
                            <div className="sticky top-[100px] h-[calc(100vh-120px)] flex flex-col">
                                <div className="border rounded-lg overflow-hidden flex flex-col h-full bg-white shadow-sm">
                                    <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                                        <h6 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                                            Live Preview
                                        </h6>
                                        <div className="flex gap-1">
                                            <div className="w-2 h-2 rounded-full bg-red-400" />
                                            <div className="w-2 h-2 rounded-full bg-yellow-400" />
                                            <div className="w-2 h-2 rounded-full bg-green-400" />
                                        </div>
                                    </div>

                                    <div className="flex-grow overflow-auto p-4 md:p-6 bg-gray-100">
                                        <div className="shadow-2xl bg-white mx-auto overflow-hidden origin-top transition-transform duration-300">
                                            {currentCV?.layoutId?.slug === 'modern' || currentCV?.layoutId?.columns === 2 ? (
                                                <ModernCVRenderer cvData={formData.data} />
                                            ) : (
                                                <div className="p-4">
                                                    {/* Header / Basic */}
                                                    <div className="text-center mb-6">
                                                        <h4 className="text-3xl font-bold">
                                                            {formData.data.basicDetails.name || "Your Name"}
                                                        </h4>
                                                        <p className="text-base text-gray-600">
                                                            {formData.data.basicDetails.email || ""}{" "}
                                                            {formData.data.basicDetails.phone ? `| ${formData.data.basicDetails.phone} ` : ""}
                                                        </p>
                                                        {formData.data.basicDetails.address && (
                                                            <p className="text-sm text-gray-500">{formData.data.basicDetails.address}</p>
                                                        )}
                                                    </div>

                                                    {/* Summary */}
                                                    {formData.data.basicDetails.introductoryParagraph && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Summary
                                                            </h6>
                                                            <p className="text-sm text-gray-700">{formData.data.basicDetails.introductoryParagraph}</p>
                                                        </div>
                                                    )}

                                                    {/* Experience */}
                                                    {formData.data.experience && formData.data.experience.length > 0 && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Experience
                                                            </h6>
                                                            {formData.data.experience.map((exp, i) => (
                                                                <div key={i} className="mb-4">
                                                                    <p className="font-bold text-gray-800">
                                                                        {exp.position || "Position"}
                                                                    </p>
                                                                    <p className="text-sm text-gray-600">
                                                                        {exp.organizationName || ""} {exp.duration ? `| ${exp.duration} ` : ""}
                                                                    </p>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Education */}
                                                    {formData.data.education && formData.data.education.length > 0 && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Education
                                                            </h6>
                                                            {formData.data.education.map((edu, i) => (
                                                                <div key={i} className="mb-4">
                                                                    <p className="font-bold text-gray-800">
                                                                        {edu.institution || "Institution"}
                                                                    </p>
                                                                    <p className="text-sm text-gray-600">{edu.degreeName || ""}</p>
                                                                    {edu.endDate && <p className="text-xs text-gray-500">{edu.endDate}</p>}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Projects */}
                                                    {formData.data.projects && formData.data.projects.length > 0 && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Projects
                                                            </h6>
                                                            {formData.data.projects.map((p, i) => (
                                                                <div key={i} className="mb-4">
                                                                    <p className="font-bold text-gray-800">
                                                                        {p.projectTitle || "Project Title"}
                                                                    </p>
                                                                    <p className="text-sm text-gray-600">
                                                                        {p.technologies ? p.technologies : ""}
                                                                        {p.duration ? ` | ${p.duration} ` : ""}
                                                                    </p>
                                                                    {p.description && <p className="text-sm text-gray-700 mt-1">{p.description}</p>}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Skills */}
                                                    {formData.data.skills && formData.data.skills.length > 0 && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Skills
                                                            </h6>
                                                            <div className="flex flex-wrap gap-2">
                                                                {formData.data.skills.map((skill, i) => (
                                                                    <span key={i} className="bg-gray-200 px-2 py-1 rounded text-xs text-gray-700">
                                                                        {skill.skillName}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Social Profiles */}
                                                    {formData.data.socialProfiles && formData.data.socialProfiles.length > 0 && (
                                                        <div className="mb-6">
                                                            <h6 className="border-b mb-2 text-lg font-semibold">
                                                                Social Profiles
                                                            </h6>
                                                            <div className="flex flex-wrap gap-4">
                                                                {formData.data.socialProfiles.map((profile, i) => (
                                                                    <div key={i} className="flex flex-col">
                                                                        <p className="font-bold text-sm text-gray-800">
                                                                            {profile.platformName}
                                                                        </p>
                                                                        {profile.profileLink && (
                                                                            <a
                                                                                href={profile.profileLink}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="text-blue-600 text-xs hover:underline"
                                                                            >
                                                                                {profile.profileLink}
                                                                            </a>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </Box>
        </>
    );
};

export default CVEditor;
