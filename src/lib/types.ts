export interface Track {
  id: string; // YouTube video id
  title: string;
  artist: string;
  dur?: number; // seconds
  art?: string; // base url of square album art (googleusercontent), sized via =wN-hN
  album?: string;
  bad?: boolean; // not embeddable / unavailable
  meta?: boolean; // placeholder title/artist that still needs to be resolved
}

export interface Playlist {
  id: string;
  name: string;
  ids: string[];
  created: number;
  updated: number;
  listId?: string; // original YouTube (Music) playlist id, used for re-sync
  syncedAt?: number;
}

export type Repeat = "off" | "all" | "one";

export interface RemoteList {
  id: string;
  name: string;
  by: string;
  count?: number;
  art?: string;
  thumb?: string;
}
