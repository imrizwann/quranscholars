import { useRef, useState } from "react";
import { toast } from "sonner";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import SelectField from "@/components/ui/SelectField.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useGetPersonEmailQuery,
  useSendPersonEmailMutation,
} from "@/services/api/emailsApi.js";
import { emailReason } from "./email-reasons.js";

// Shows exactly what one person would receive, and sends it after confirming.
export default function PersonEmail({ person, types }) {
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState(types[0].type);
  const preview = useGetPersonEmailQuery(
    { id: person._id, type },
    { skip: !open, refetchOnMountOrArgChange: true },
  );
  const [send, sending] = useSendPersonEmailMutation();
  const data = preview.isFetching ? null : preview.currentData;
  const name = person.name || person.email;

  async function confirm() {
    try {
      const result = await send({ id: person._id, type }).unwrap();
      if (result.status === "refused") {
        toast.error(`Not sent: ${emailReason(result.reason)}.`);
        return;
      }
      setOpen(false);
      if (result.status === "sent") toast.success(`Email sent to ${name}`);
      else
        toast.info(
          `Not sent yet: ${emailReason(result.reason)}. It will be tried again automatically.`,
        );
    } catch (failure) {
      toast.error(userMessage(failure, "The email could not be sent."));
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="cw-button mk-send"
        aria-label={`Send email to ${name}`}
        onClick={() => setOpen(true)}
      >
        Send email
      </button>
      <ConfirmationModal
        open={open}
        title={`Send an email to ${name}`}
        description={`It goes to ${person.email}.`}
        confirmLabel="Send"
        busy={sending.isLoading}
        busyLabel="Sending"
        confirmDisabled={!data?.allowed}
        returnFocus={button}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      >
        <div className="mk-compose">
          <SelectField
            label="Email"
            value={type}
            onChange={setType}
            disabled={sending.isLoading}
            options={types.map((item) => ({
              value: item.type,
              label: item.label,
            }))}
          />
          {preview.isFetching && (
            <LoadingState variant="inline" label="Loading preview" />
          )}
          {preview.error && !preview.isFetching && (
            <div className="mk-error" role="alert">
              <span>
                {userMessage(preview.error, "The preview could not be loaded.")}
              </span>
              <AsyncButton className="cw-button" onClick={preview.refetch}>
                Try again
              </AsyncButton>
            </div>
          )}
          {data && !data.allowed && (
            <p className="mk-note" data-tone="warning" role="status">
              This email cannot be sent: {emailReason(data.reason)}.
            </p>
          )}
          {data?.allowed && (
            <div className="mk-preview">
              <strong>{data.subject}</strong>
              <p>{data.text}</p>
            </div>
          )}
        </div>
      </ConfirmationModal>
    </>
  );
}
