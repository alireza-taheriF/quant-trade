import { Suspense } from "react";
import { Studio } from "./Studio";

export const metadata = { title: "استودیوی استراتژی" };

export default function Page() {
  return (
    <Suspense>
      <Studio />
    </Suspense>
  );
}
