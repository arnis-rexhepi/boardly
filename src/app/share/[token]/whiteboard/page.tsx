import type { Metadata } from "next";
import { getSharedBoard } from "@/server/board-pages";
import { ShareScreen } from "../share-screen";

export async function generateMetadata({ params }: PageProps<"/share/[token]/whiteboard">): Promise<Metadata> {
  const { token } = await params;
  const snapshot = await getSharedBoard(token);
  return { title: `${snapshot.board.title} whiteboard`, robots: { index: false, follow: false } };
}

/** Public read-only view of a board's whiteboard. */
export default async function SharedWhiteboardPage({ params }: PageProps<"/share/[token]/whiteboard">) {
  const { token } = await params;
  return <ShareScreen token={token} view="whiteboard" />;
}
