import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  Upload,
  X,
  AlertCircle,
  RefreshCw,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import { uploadStudentPhoto, validateStudentPhotoFile } from '../services/cloudinaryService';
import { DEFAULT_STUDENT_AVATAR, getStudentThumbnailUrl } from '../constants/avatars';

/**
 * Professional Student Profile Photo Upload Component
 * 
 * Replaces cartoon avatar picker with direct device photo selection,
 * drag-and-drop, instant client preview, and signed Cloudinary upload.
 */
export default function StudentProfilePhotoUpload({
  value = null,
  onChange,
  disabled = false,
  className = ''
}) {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState(null);
  const [localPreview, setLocalPreview] = useState(null);
  const [lastUploadedFile, setLastUploadedFile] = useState(null);
  const [uploadSuccessNotice, setUploadSuccessNotice] = useState(false);

  // Revoke object URL on unmount or when preview changes
  useEffect(() => {
    return () => {
      if (localPreview && localPreview.startsWith('blob:')) {
        URL.revokeObjectURL(localPreview);
      }
    };
  }, [localPreview]);

  const activePhotoUrl = localPreview || value;
  const hasPhoto = Boolean(activePhotoUrl && activePhotoUrl !== DEFAULT_STUDENT_AVATAR);

  const handleFileSelection = async (file) => {
    if (!file || disabled) return;

    setErrorMessage(null);
    setUploadSuccessNotice(false);

    // 1. Validate
    const validation = validateStudentPhotoFile(file);
    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    // 2. Generate immediate local preview for smooth UI feedback
    const blobUrl = URL.createObjectURL(file);
    setLocalPreview(blobUrl);
    setLastUploadedFile(file);

    // 3. Initiate signed Cloudinary upload
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const result = await uploadStudentPhoto(file, (percent) => {
        setUploadProgress(percent);
      });

      if (result?.url) {
        if (onChange) {
          onChange(result.url);
        }
        setUploadSuccessNotice(true);
        setTimeout(() => setUploadSuccessNotice(false), 3000);
      }
    } catch (err) {
      console.error('Photo upload failed:', err);
      const serverErr = err?.response?.data?.error;
      const msg = (typeof serverErr === 'string' ? serverErr : serverErr?.message)
        || (typeof err?.response?.data?.message === 'string' ? err?.response?.data?.message : null)
        || err?.message 
        || t('students.photo_upload_failed', 'Photo upload failed. Please try again.');
      setErrorMessage(msg);
      // Keep local preview so user does not lose selection and can retry with one click
    } finally {
      setIsUploading(false);
    }
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
    // Reset file input so re-selecting same file triggers onChange
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;

    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
  };

  const handleRemovePhoto = (e) => {
    e.stopPropagation();
    if (localPreview && localPreview.startsWith('blob:')) {
      URL.revokeObjectURL(localPreview);
    }
    setLocalPreview(null);
    setLastUploadedFile(null);
    setErrorMessage(null);
    setUploadSuccessNotice(false);
    if (onChange) {
      onChange(null);
    }
  };

  const handleRetryUpload = (e) => {
    e.stopPropagation();
    if (lastUploadedFile) {
      handleFileSelection(lastUploadedFile);
    } else if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const triggerBrowse = () => {
    if (!disabled && !isUploading && fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Hidden Native File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        disabled={disabled || isUploading}
        className="hidden"
        aria-label={t('students.avatar_photo', 'Student Profile Photo')}
      />

      {/* Label and Badge */}
      <div className="flex items-center justify-between">
        <label className="font-semibold text-slate-700 dark:text-[#CBD5E1] text-xs flex items-center gap-1.5">
          <Camera size={13} className="text-[#4338CA] dark:text-indigo-400" />
          <span>{t('students.avatar_photo', 'Student Photo')}</span>
          <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
            {t('common.optional', 'Optional')}
          </span>
        </label>

        {hasPhoto && !isUploading && (
          <button
            type="button"
            onClick={handleRemovePhoto}
            disabled={disabled}
            className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:underline disabled:opacity-50"
          >
            <X size={12} />
            <span>{t('students.remove_photo', 'Remove Photo')}</span>
          </button>
        )}
      </div>

      {/* Photo Display & Dropzone Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={triggerBrowse}
        className={`relative rounded-xl p-3 border-2 border-dashed transition-all cursor-pointer select-none ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
            : hasPhoto
            ? 'border-slate-200 dark:border-[#29364D] bg-slate-50/60 dark:bg-[#1E293B]/40 hover:border-indigo-400 dark:hover:border-indigo-500'
            : 'border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#111C32] hover:border-indigo-400 dark:hover:border-indigo-500'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <div className="flex items-center gap-3.5">
          {/* Avatar Thumbnail Frame */}
          <div className="relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden shrink-0 bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-[#29364D] shadow-xs flex items-center justify-center">
            {hasPhoto ? (
              <img
                src={getStudentThumbnailUrl(activePhotoUrl, 160, 160)}
                alt="Student Profile"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_STUDENT_AVATAR;
                }}
              />
            ) : (
              <img
                src={DEFAULT_STUDENT_AVATAR}
                alt="Neutral Avatar Placeholder"
                className="w-full h-full object-cover opacity-70"
              />
            )}

            {/* Uploading Overlay */}
            {isUploading && (
              <div className="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center text-white backdrop-blur-xs">
                <Loader2 size={18} className="animate-spin text-indigo-400" />
                <span className="text-[10px] font-bold mt-1">{uploadProgress}%</span>
              </div>
            )}
          </div>

          {/* Text and Actions */}
          <div className="flex-1 min-w-0">
            {isUploading ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Loader2 size={12} className="animate-spin text-indigo-500" />
                    <span>{t('students.uploading_photo', 'Uploading photo to secure cloud...')}</span>
                  </span>
                  <span className="text-indigo-600 dark:text-indigo-400">{uploadProgress}%</span>
                </div>
                {/* Progress Bar */}
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 h-full rounded-full transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            ) : hasPhoto ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC]">
                  {uploadSuccessNotice ? (
                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={13} />
                      <span>{t('students.photo_upload_success', 'Photo saved successfully')}</span>
                    </span>
                  ) : (
                    <span>{t('students.photo_ready', 'Student photo selected')}</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {t('students.click_to_change', 'Click to replace or drop a new photograph')}
                </p>
                <div className="pt-0.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700">
                    <Camera size={11} />
                    <span>{t('students.change_photo', 'Change Photo')}</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5">
                  <Upload size={13} className="text-indigo-500" />
                  <span>{t('students.upload_photo', 'Upload Student Photo')}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {t('students.drag_drop_photo', 'Drag & drop image here or click to browse')}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">
                  {t('students.photo_hint', 'JPG, PNG, or WebP up to 5MB')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Error Alert with Retry */}
      {errorMessage && (
        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-start justify-between gap-2 text-rose-700 dark:text-rose-300 text-xs">
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertCircle size={14} className="shrink-0 mt-0.5 text-rose-500" />
            <span className="break-words">{errorMessage}</span>
          </div>
          {lastUploadedFile && (
            <button
              type="button"
              onClick={handleRetryUpload}
              className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-rose-800 dark:text-rose-200 hover:underline cursor-pointer bg-white dark:bg-rose-900/50 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-800"
            >
              <RefreshCw size={11} />
              <span>{t('common.retry', 'Retry')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
