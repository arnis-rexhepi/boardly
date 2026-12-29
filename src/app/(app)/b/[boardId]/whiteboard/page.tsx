import type { Metadata } from "next";
import { getMemberBoard } from "@/server/board-pages";
import { BoardScreen } from "../board-screen";

export async function generateMetadata({ params }: PageProps<"/b/[boardId]/whiteboard">): Promise<Metadata> {
  const { boardId } = await params;
  const snapshot = await getMemberBoard(boardId);
  return { title: `${snapshot.board.title} whiteboard · ${snapshot.workspace.name}` };
}

/** A board's shared whiteboard with sticky notes. */
export default async function WhiteboardPage({ params }: PageProps<"/b/[boardId]/whiteboard">) {
  const { boardId } = await params;
  return <BoardScreen boardId={boardId} view="whiteboard" />;
}
