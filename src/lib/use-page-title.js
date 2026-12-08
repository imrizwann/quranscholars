import { useEffect } from "react";

// For pages whose title depends on loaded data, such as a course or certificate. RouteMetadata
// titles every other page; it runs first, so a title set here replaces its general one.
export default function usePageTitle(title) {
  useEffect(() => {
    if (title) document.title = `${title} | DarsLearn`;
  }, [title]);
}
