import React, { useState, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  LinearProgress,
  Alert,
  Chip,
  IconButton,
} from '@mui/material';
import { CloudUpload, Close, Delete } from '@mui/icons-material';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { appleSpring, motionDuration } from '../utils/motion';

interface UploadDialogProps {
  open: boolean;
  onClose: () => void;
  onUpload: (files: File[]) => Promise<void>;
}

const UploadDialog: React.FC<UploadDialogProps> = ({ open, onClose, onUpload }) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const validFiles = files.filter(file => {
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      return validTypes.includes(file.type) && file.size <= 10 * 1024 * 1024; // 10MB limit
    });
    
    if (validFiles.length !== files.length) {
      setError('Some files were skipped. Only JPG, PNG, GIF, and WebP files under 10MB are allowed.');
    } else {
      setError(null);
    }
    
    setSelectedFiles(prev => [...prev, ...validFiles]);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files);
    const validFiles = files.filter(file => {
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      return validTypes.includes(file.type) && file.size <= 10 * 1024 * 1024;
    });
    
    if (validFiles.length !== files.length) {
      setError('Some files were skipped. Only JPG, PNG, GIF, and WebP files under 10MB are allowed.');
    } else {
      setError(null);
    }
    
    setSelectedFiles(prev => [...prev, ...validFiles]);
  };

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    
    setUploading(true);
    setError(null);
    
    try {
      await onUpload(selectedFiles);
      setSelectedFiles([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (!uploading) {
      setSelectedFiles([]);
      setError(null);
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} closeAfterTransition={false} maxWidth="sm" fullWidth>
      <DialogTitle className="relative pr-12">
        Upload Stickers
        <IconButton
          onClick={handleClose}
          disabled={uploading}
          className="!absolute !right-2 !top-2"
        >
          <Close />
        </IconButton>
      </DialogTitle>
      
      <DialogContent>
        <div
          role="button"
          tabIndex={0}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="cursor-pointer rounded-lg border-2 border-dashed border-app-primary p-8 text-center transition-[background-color,border-color] duration-200 ease hover-fine:hover:bg-app-hover"
        >
          <CloudUpload className="mb-4 !text-5xl text-app-primary" />
          <Typography variant="h6" gutterBottom>
            Drop files here or click to browse
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Supports JPG, PNG, GIF, WebP (max 10MB each)
          </Typography>
          
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
            onChange={handleFileSelect}
            className="hidden"
          />
        </div>

        {error ? (
          <Alert severity="warning" className="mt-4">
            {error}
          </Alert>
        ) : null}

        <AnimatePresence initial={false}>
          {selectedFiles.length > 0 ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={prefersReducedMotion ? { duration: motionDuration.micro } : appleSpring.snappy}
            >
              <Typography variant="subtitle1" className="mt-6 mb-2">
                Selected Files ({selectedFiles.length})
              </Typography>
              <div className="flex flex-wrap gap-2">
                {selectedFiles.map((file, index) => (
                  <Chip
                    key={index}
                    label={file.name}
                    onDelete={() => removeFile(index)}
                    deleteIcon={<Delete />}
                    variant="outlined"
                    className="max-w-[200px]"
                  />
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {uploading ? (
          <div className="mt-4">
            <Typography variant="body2" gutterBottom>
              Uploading files...
            </Typography>
            <LinearProgress />
          </div>
        ) : null}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={uploading}>
          Cancel
        </Button>
        <Button
          onClick={handleUpload}
          variant="contained"
          disabled={selectedFiles.length === 0 || uploading}
        >
          Upload {selectedFiles.length > 0 && `(${selectedFiles.length})`}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default UploadDialog;
