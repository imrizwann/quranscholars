import { videoPreparationMessage } from "@/lib/user-messages.js";
import ProtectedLessonVideo from "@/features/recorded-courses/components/ProtectedLessonVideo.jsx";
import { useEffect, useRef, useState } from "react";
import {
  unwrapAbortable,
  readableError,
  uploadVideoFile,
  videoMetadata,
  processingWasAccepted,
} from "./courseApi.js";
import VideoProgress from "./VideoProgress.jsx";
import VideoPreview from "./VideoPreview.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import { Upload, UploadCloud, RefreshCw, Trash2 } from "lucide-react";
import {
  usePrepareVideoUploadMutation,
  useProcessVideoMutation,
} from "@/services/api/instructor/recordedCoursesApi.js";
import { isTemporaryConnectionError } from "@/services/api/transient-retry.js";

const processingConnectionMessage =
  "Your video finished uploading, but we could not confirm that preparation started. Select Prepare video to retry using the uploaded file. You do not need to upload it again.";

export default function VideoUploadPanel({
  path,
  target,
  video,
  playbackSource = null,
  disabled,
  deleting = false,
  onBusy,
  onChanged,
  onDelete,
  showRemoveAction = true,
  onActivityChange,
  // A collapsed curriculum lesson passes false, so its preview player (and its playback
  // request) mounts only when the lesson is opened. Uploads keep running either way.
  previewActive = true,
}) {
  const [prepareUpload, { reset: resetUpload }] =
    usePrepareVideoUploadMutation();
  const [processVideo] = useProcessVideoMutation();
  const [file, setFile] = useState(null);
  const [uploadedPreview, setUploadedPreview] = useState(null);
  const [phase, setPhase] = useState("");
  const [action, setAction] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [unconfirmedUploadId, setUnconfirmedUploadId] = useState(null);
  const controller = useRef(null);
  const mounted = useRef(true);
  const input = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const status = video?.status || "NOT_UPLOADED";
  const savedPlaybackSource = status === "COMPLETED" ? playbackSource : null;
  const previewFile =
    file ||
    (!savedPlaybackSource &&
    uploadedPreview?.uploadId === video?.uploadId &&
    !["NOT_UPLOADED", "DELETING"].includes(status)
      ? uploadedPreview?.file
      : null);
  const processingConfirmed = processingWasAccepted(video, unconfirmedUploadId);
  const processingUploadId = unconfirmedUploadId || video?.uploadId;
  const busy = Boolean(phase);
  const locked = disabled || busy;
  const serverBusy = ["QUEUED", "PROCESSING", "PROCESSED", "DELETING"].includes(
    status,
  );
  useEffect(() => {
    onActivityChange?.(phase ? { phase, progress } : null);
  }, [phase, progress, onActivityChange]);
  const [dragging, setDragging] = useState(false);

  // Shared by the file picker and drag-and-drop.
  function choose(selectedFile) {
    if (!selectedFile || locked) return;
    setError("");
    setNotice("");
    setUnconfirmedUploadId(null);
    try {
      videoMetadata(selectedFile);
      setFile(selectedFile);
      setUploadedPreview(null);
    } catch (failure) {
      setError(readableError(failure));
      if (input.current) input.current.value = "";
      setFile(null);
    }
  }
  function clearSelection() {
    setFile(null);
    setError("");
    setNotice("");
    if (input.current) input.current.value = "";
  }

  async function upload() {
    if (controller.current || locked || serverBusy) return;
    let metadata;
    try {
      metadata = videoMetadata(file);
    } catch (failure) {
      setError(readableError(failure));
      return;
    }
    controller.current = new AbortController();
    const signal = controller.current.signal;
    onBusy(true);
    setError("");
    setNotice("");
    setUnconfirmedUploadId(null);
    setProgress(0);
    setAction("upload");
    setPhase("Starting upload");
    let uploaded = false;
    let uploadId;
    try {
      const reservation = await unwrapAbortable(
        prepareUpload({ ...target, metadata }),
        signal,
      );
      uploadId = reservation.uploadId;
      resetUpload();
      if (signal.aborted) return;
      setPhase("Uploading");
      await uploadVideoFile(reservation.uploadUrl, file, metadata.contentType, {
        signal,
        onProgress: setProgress,
      });
      uploaded = true;
      setPhase("Preparing video");
      const result = await unwrapAbortable(
        processVideo({ ...target, uploadId: reservation.uploadId }),
        signal,
      );
      const message = videoPreparationMessage(result);
      if (mounted.current) {
        setNotice(message);
        setUploadedPreview({ file, uploadId: reservation.uploadId });
        setFile(null);
        if (input.current) input.current.value = "";
      }
    } catch (failure) {
      if (mounted.current) {
        const preparationUnconfirmed =
          uploaded && isTemporaryConnectionError(failure);
        if (preparationUnconfirmed) {
          setUnconfirmedUploadId(uploadId);
        }
        if (uploaded) {
          setUploadedPreview({ file, uploadId });
          setFile(null);
          if (input.current) input.current.value = "";
        }
        onChanged();
        setError(
          preparationUnconfirmed
            ? processingConnectionMessage
            : readableError(failure),
        );
      }
    } finally {
      controller.current = null;
      resetUpload();
      if (mounted.current) {
        setPhase("");
        setAction("");
        onBusy(false);
      }
    }
  }

  async function process() {
    if (
      controller.current ||
      locked ||
      !processingUploadId ||
      processingConfirmed ||
      (!unconfirmedUploadId &&
        !["UPLOADING", "UPLOADED", "FAILED"].includes(status))
    )
      return;
    controller.current = new AbortController();
    onBusy(true);
    setAction("process");
    setPhase("Preparing video");
    setError("");
    setNotice("");
    try {
      const result = await unwrapAbortable(
        processVideo({ ...target, uploadId: processingUploadId }),
        controller.current.signal,
      );
      const message = videoPreparationMessage(result);
      if (mounted.current) {
        setUnconfirmedUploadId(null);
        setNotice(message);
      }
    } catch (failure) {
      if (mounted.current) {
        if (isTemporaryConnectionError(failure))
          setUnconfirmedUploadId(processingUploadId);
        setError(
          isTemporaryConnectionError(failure)
            ? processingConnectionMessage
            : readableError(failure),
        );
        onChanged();
      }
    } finally {
      controller.current = null;
      if (mounted.current) {
        setPhase("");
        setAction("");
        onBusy(false);
      }
    }
  }

  const hasVideo = status !== "NOT_UPLOADED";
  const lessonPlayer =
    Boolean(target.lessonId) && status === "COMPLETED" && !file;
  // Show the preview only when there is something to play; status cards explain every other state.
  const showPreview =
    lessonPlayer ||
    Boolean(previewFile) ||
    Boolean(savedPlaybackSource) ||
    status === "COMPLETED";
  const canChoose = !serverBusy && !busy;
  const showUpload = (!serverBusy && file) || action === "upload";
  const showPrepare =
    !file &&
    processingUploadId &&
    !processingConfirmed &&
    (["UPLOADING", "UPLOADED", "FAILED"].includes(status) ||
      unconfirmedUploadId ||
      action === "process");
  const subject = target.lessonId ? "lesson video" : "introduction video";
  const dropHandlers = locked
    ? {}
    : {
        onDragOver: (event) => {
          event.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: (event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer?.files?.[0]);
        },
      };

  const zoneVisible = canChoose && !file;
  const removeButton = (
    <AsyncButton
      className="cw-button cw-danger cw-button-compact"
      aria-label={
        target.lessonId ? "Remove lesson video" : "Remove introduction video"
      }
      title={
        target.lessonId ? "Remove lesson video" : "Remove introduction video"
      }
      loading={deleting}
      loadingLabel="Removing"
      disabled={locked}
      onClick={() => onDelete(path, "video", target)}
    >
      <Trash2 size={15} aria-hidden="true" />
      Remove
    </AsyncButton>
  );
  const chooseButton = (
    <button
      type="button"
      className="cw-button cw-button-compact"
      disabled={locked}
      onClick={() => input.current?.click()}
    >
      <Upload size={15} aria-hidden="true" />
      {file
        ? "Choose another file"
        : hasVideo
          ? "Choose replacement"
          : "Choose video"}
    </button>
  );

  return (
    <div className="cw-video">
      <div className="cw-video-layout" data-preview={showPreview || undefined}>
        <div className="cw-stack cw-video-upload">
          {canChoose && (
            <input
              id={`video-upload-${target.courseId}-${target.lessonId || "trailer"}`}
              aria-label={
                target.lessonId
                  ? "Choose a lesson video"
                  : "Choose an introduction video"
              }
              ref={input}
              hidden
              type="file"
              accept=".mp4,.mov,.webm,.mkv"
              disabled={locked}
              onChange={(event) => choose(event.target.files?.[0])}
            />
          )}
          <VideoProgress
            video={video}
            phase={phase}
            progress={progress}
            file={file}
            unconfirmed={Boolean(unconfirmedUploadId)}
            accepted={
              Boolean(notice) &&
              !error &&
              ["UPLOADING", "UPLOADED"].includes(status)
            }
            onClear={!locked ? clearSelection : undefined}
          />
          {error && !processingConfirmed && (
            <p className="cw-error" role="alert">
              {error}
            </p>
          )}
          {(showUpload ||
            showPrepare ||
            phase === "Uploading" ||
            (showRemoveAction &&
              status !== "NOT_UPLOADED" &&
              !zoneVisible)) && (
            <div className="cw-row cw-video-actions">
              {showUpload && (
                <AsyncButton
                  className="cw-button cw-primary"
                  loading={action === "upload"}
                  loadingLabel={phase}
                  disabled={locked || !file}
                  onClick={() => {
                    try {
                      videoMetadata(file);
                      setConfirmation("upload");
                    } catch (failure) {
                      setError(readableError(failure));
                    }
                  }}
                >
                  <Upload size={16} aria-hidden="true" />
                  {video?.uploadId ? "Replace video" : "Upload video"}
                </AsyncButton>
              )}
              {canChoose && file && chooseButton}
              {showPrepare && (
                <AsyncButton
                  className="cw-button cw-primary"
                  loading={action === "process"}
                  loadingLabel="Preparing video"
                  disabled={locked}
                  onClick={() => setConfirmation("process")}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                  {status === "FAILED" && !unconfirmedUploadId
                    ? "Try again"
                    : "Prepare video"}
                </AsyncButton>
              )}
              {phase === "Uploading" && (
                <button
                  type="button"
                  className="cw-button"
                  onClick={() => setConfirmation("cancel")}
                >
                  Cancel upload
                </button>
              )}
              {showRemoveAction &&
                status !== "NOT_UPLOADED" &&
                !zoneVisible &&
                removeButton}
            </div>
          )}
          {zoneVisible && (
            <div
              className="cw-video-file"
              data-variant={hasVideo ? "replace" : "empty"}
              data-dragging={dragging || undefined}
              data-disabled={locked || undefined}
              {...dropHandlers}
            >
              <span className="cw-video-file-icon" aria-hidden="true">
                <UploadCloud size={20} />
              </span>
              <div className="cw-video-file-copy">
                <strong>
                  {hasVideo ? `Replace the ${subject}` : `Add the ${subject}`}
                </strong>
                <span className="cw-field-hint">
                  Drag a video here or choose a file. MP4, MOV, WebM or MKV.
                  {hasVideo
                    ? " A new upload replaces the current video."
                    : " We prepare it for playback after upload."}
                </span>
              </div>
              <div className="cw-video-file-actions">
                {chooseButton}
                {showRemoveAction && hasVideo && removeButton}
              </div>
            </div>
          )}
        </div>
        {showPreview &&
          (lessonPlayer ? (
            <section className="cw-video-preview" aria-label="Lesson preview">
              <div className="cw-preview-heading">
                <h3>Lesson preview</h3>
              </div>
              {previewActive && (
                <ProtectedLessonVideo
                  key={`${target.lessonId}/${video?.uploadId}`}
                  target={target}
                  title={video?.originalFileName || "Lesson preview"}
                />
              )}
              <p className="cw-field-hint cw-preview-caption">
                Only you and learners with course access can play this lesson.
              </p>
            </section>
          ) : (
            <VideoPreview
              file={previewFile}
              hasUploadedVideo={status !== "NOT_UPLOADED"}
              status={status}
              playbackSource={savedPlaybackSource}
              title={video?.originalFileName || "Video preview"}
            />
          ))}
      </div>
      <ConfirmationModal
        open={confirmation !== null}
        title={
          confirmation === "cancel"
            ? "Cancel this upload?"
            : confirmation === "process"
              ? "Prepare this video?"
              : video?.uploadId
                ? "Replace this video?"
                : "Upload this video?"
        }
        description={
          confirmation === "cancel"
            ? "The file transfer will stop. You can select the file again to restart the upload."
            : confirmation === "process"
              ? "We will prepare your uploaded video for playback. You can follow its progress here."
              : video?.uploadId
                ? "The current video will be replaced. Keep this page open until the new file finishes uploading. We will then prepare it for playback."
                : "Keep this page open until the file finishes uploading. We will then prepare it for playback."
        }
        confirmLabel={
          confirmation === "cancel"
            ? "Cancel upload"
            : confirmation === "process"
              ? "Prepare video"
              : video?.uploadId
                ? "Replace video"
                : "Upload video"
        }
        cancelLabel={confirmation === "cancel" ? "Keep uploading" : "Cancel"}
        danger={
          confirmation === "cancel" ||
          (confirmation === "upload" && Boolean(video?.uploadId))
        }
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          setConfirmation(null);
          if (confirmation === "upload") void upload();
          else if (confirmation === "process") void process();
          else if (confirmation === "cancel" && phase === "Uploading")
            controller.current?.abort();
        }}
      >
        {confirmation === "upload" && file && (
          <p className="mt-4 break-words rounded-lg border border-primary/15 bg-primary/5 px-4 py-3 text-sm">
            {file.name}{" "}
            <span className="text-muted-foreground">
              ({(file.size / 1024 / 1024).toFixed(1)} MB)
            </span>
          </p>
        )}
      </ConfirmationModal>
    </div>
  );
}
