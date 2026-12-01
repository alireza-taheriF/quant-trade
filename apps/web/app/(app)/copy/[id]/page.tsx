import { getMasters, getMaster } from "../../../../lib/masters";
import { MasterProfile } from "./MasterProfile";

export function generateStaticParams() {
  return getMasters().map((m) => ({ id: m.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = getMaster(id);
  return { title: m ? `کپی از ${m.name}` : "تریدر مرجع" };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MasterProfile id={id} />;
}
