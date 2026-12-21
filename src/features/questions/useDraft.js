import { useCallback, useEffect, useState } from "react";

// Unsent text, kept while the page is open: changing tabs, lessons or questions must
// not lose what somebody was writing. Never saved on the device.
const drafts = new Map();
const EMPTY = { text: "", requestId: null };

// key: who is writing, and where. Another account on this device has other keys.
export default function useDraft(key) {
  const [draft, setDraft] = useState(() => drafts.get(key) || EMPTY);
  useEffect(() => setDraft(drafts.get(key) || EMPTY), [key]);
  const save = useCallback(
    (next) => {
      if (next.text) drafts.set(key, next);
      else drafts.delete(key);
      setDraft(next);
    },
    [key],
  );
  return {
    text: draft.text,
    setText: (text) => save({ text, requestId: null }),
    // The same text keeps its id, so sending it again after a lost connection never
    // creates a second message.
    requestId() {
      const requestId = draft.requestId || crypto.randomUUID();
      save({ text: draft.text, requestId });
      return requestId;
    },
    clear: () => save(EMPTY),
  };
}
