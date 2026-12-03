import { Suspense } from "react";
import { GrRegister } from "./gr-register";

export default function GrPage() {
  return (
    <Suspense fallback={null}>
      <GrRegister />
    </Suspense>
  );
}
