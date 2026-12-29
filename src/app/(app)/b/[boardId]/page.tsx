import type { Metadata } from "next";
import { getMemberBoard } from "@/server/board-pages";
import { BoardScreen } from "./board-screen";

export async function generateMetadata({ params }: PageProps<"/b/[boardId]">): Promise<Metadata> {
  const { boardId } = await params;
  const snapshot = await getMemberBoard(boardId);
  return { title: `${snapshot.board.title} · ${snapshot.workspace.name}` };
}

/** A board's lists and cards. */
export default async function BoardPage({ params }: PageProps<"/b/[boardId]">) {
  const { boardId } = await params;
  return <BoardScreen boardId={boardId} view="board" />;
}
