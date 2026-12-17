import { Suspense } from "react";
import RoomApp from "@/components/RoomApp";

async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <RoomApp code={code} page="messages" />;
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-sm text-muted">正在打开小窝…</div>}>
      <RoomPage params={params} />
    </Suspense>
  );
}
