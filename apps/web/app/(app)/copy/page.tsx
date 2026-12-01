import { Suspense } from "react";
import { CopyMarket } from "./CopyMarket";

export const metadata = { title: "کپی‌ترید" };

export default function Page() {
  return (
    <Suspense>
      <CopyMarket />
    </Suspense>
  );
}
