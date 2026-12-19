import { Copy, ExternalLink, Heart, ListEnd, ListPlus, ListStart, Radio, Trash2 } from "lucide-react";
import type { Track } from "./types";
import { toast, useLib, useUI, type MenuEntry } from "./store";
import { artistRadio, enqueueEnd, enqueueNext } from "./engine";
import { primaryArtist } from "./format";

export function trackMenuItems(t: Track, ctx?: { playlistId?: string }): MenuEntry[] {
  const liked = useLib.getState().liked.includes(t.id);
  const items: MenuEntry[] = [
    { label: "Слушать далее", icon: ListStart, onClick: () => (enqueueNext([t.id]), toast("Добавлено: играет следующим", "ok")) },
    { label: "В конец очереди", icon: ListEnd, onClick: () => (enqueueEnd([t.id]), toast("Добавлено в очередь", "ok")) },
    "sep",
    {
      label: liked ? "Убрать из любимых" : "В любимые",
      icon: Heart,
      onClick: () => {
        useLib.getState().upsert(t);
        const on = useLib.getState().toggleLike(t.id);
        toast(on ? "Добавлено в любимые" : "Убрано из любимых", on ? "ok" : "info");
      },
    },
    { label: "Добавить в плейлист…", icon: ListPlus, onClick: () => useUI.getState().openModal({ type: "picker", ids: [t.id] }) },
  ];
  if (ctx?.playlistId === "liked") {
    items.push({ label: "Убрать из любимых", icon: Trash2, danger: true, onClick: () => useLib.getState().toggleLike(t.id) });
  } else if (ctx?.playlistId && ctx.playlistId !== "history") {
    items.push({ label: "Убрать из плейлиста", icon: Trash2, danger: true, onClick: () => useLib.getState().removeFromPlaylist(ctx.playlistId!, t.id) });
  }
  items.push("sep");
  if (t.artist) items.push({ label: `Радио: ${primaryArtist(t.artist)}`, icon: Radio, onClick: () => void artistRadio(primaryArtist(t.artist)) });
  items.push(
    { label: "Открыть в YouTube Music", icon: ExternalLink, onClick: () => window.open(`https://music.youtube.com/watch?v=${t.id}`, "_blank", "noopener") },
    {
      label: "Скопировать ссылку",
      icon: Copy,
      onClick: () => {
        navigator.clipboard?.writeText(`https://music.youtube.com/watch?v=${t.id}`).then(
          () => toast("Ссылка скопирована", "ok"),
          () => toast("Не удалось скопировать", "warn")
        );
      },
    }
  );
  return items;
}

export function openTrackMenu(x: number, y: number, t: Track, ctx?: { playlistId?: string }, anchor?: DOMRect) {
  useUI.getState().openMenu({ x, y, items: trackMenuItems(t, ctx), anchor });
}
