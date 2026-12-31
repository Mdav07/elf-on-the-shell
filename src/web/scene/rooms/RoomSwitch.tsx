import type { ReactNode } from "react";
import { palette as c } from "../../theme/index.ts";
import { ROOMS, ROOM_NAMES, type RoomId } from "../places.ts";

const ICONS: Record<RoomId, ReactNode> = {
  home: <><path d="M16 46 L50 16 L84 46" /><path d="M24 44 V82 H76 V44 L50 22Z" fill={c.berry} /><path d="M42 82 V60 H58 V82" fill={c.mustard} /></>,
  shell: <><rect x={12} y={20} width={76} height={60} rx={12} fill="#0f2a20" /><path d="M27 38 L42 50 L27 62 M50 64 H70" stroke="#6fe08a" strokeWidth={8} /></>,
  workshop: <><path d="M50 40 V88" stroke={c.ink} strokeWidth={20} /><path d="M50 40 V88" stroke="#c98d5e" strokeWidth={9} /><path d="M22 18 H66 Q82 20 86 38 Q74 34 66 44 H22Z" fill={c.sky} /></>,
};

/** Little doors to the other rooms. A hat peeks over the one the elf slipped through. */
export function RoomSwitch({ room, elfIn, onGo }: { room: RoomId; elfIn: RoomId; onGo: (room: RoomId) => void }) {
  return (
    <nav className="room__doors" aria-label="Rooms">
      {ROOMS.map((id) => {
        const giggle = id === elfIn && id !== room;
        return (
          <button key={id} type="button" className="room__door" aria-current={id === room || undefined} aria-label={`${ROOM_NAMES[id]}${giggle ? ", a giggle comes from here" : ""}`} title={ROOM_NAMES[id]} onClick={() => onGo(id)}>
            {giggle && <svg className="room__giggle" viewBox="0 0 60 44" aria-hidden="true" stroke={c.ink} strokeWidth={5} strokeLinejoin="round"><path d="M8 36 Q12 6 36 8 Q50 10 52 24 Q44 20 42 36Z" fill={c.moss} /><circle cx={52} cy={27} r={6} fill={c.white} /></svg>}
            <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke={c.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">{ICONS[id]}</svg>
          </button>
        );
      })}
    </nav>
  );
}
