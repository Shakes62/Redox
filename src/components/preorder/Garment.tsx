export type GarmentKind = 'tee' | 'hoodie' | 'cap';

/** Seams and folds: a shade darker than the garment, whatever its colour. */
const LINE = 'rgba(0, 0, 0, 0.22)';

/**
 * Flat garment silhouettes in `currentColor`. They stand in for pieces that
 * don't exist yet, so the teaser never promises a product the owner hasn't chosen.
 */
export function Garment({ kind, className }: { kind: GarmentKind; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="currentColor" focusable="false" viewBox="0 0 200 200">
      {kind === 'tee' ? (
        <>
          <path d="M70 24C78 32 88 36 100 36C112 36 122 32 130 24L168 40L193 82L163 96L157 84V184Q100 191 43 184V84L37 96L7 82L32 40Z" />
          <path d="M70 24C78 32 88 36 100 36C112 36 122 32 130 24" fill="none" stroke={LINE} strokeWidth="5" />
          <path d="M157 84V112M43 84V112" fill="none" stroke={LINE} strokeWidth="2" />
        </>
      ) : null}

      {kind === 'hoodie' ? (
        <>
          <path d="M64 50C62 24 80 8 100 8C120 8 138 24 136 50L168 58C180 62 185 72 187 84L197 168L174 175L160 100V178L163 193H37L40 178V100L26 175L3 168L13 84C15 72 20 62 32 58Z" />
          <path d="M80 50C80 30 90 21 100 21C110 21 120 30 120 50C112 58 88 58 80 50Z" fill={LINE} />
          <path d="M93 57L91 88M107 57L109 88" fill="none" stroke={LINE} strokeLinecap="round" strokeWidth="3" />
          <path d="M64 142H136L145 172H55Z" fill="none" stroke={LINE} strokeLinejoin="round" strokeWidth="3" />
          <path d="M40 178H160M26 175L3 168M174 175L197 168" fill="none" stroke={LINE} strokeWidth="3" />
        </>
      ) : null}

      {kind === 'cap' ? (
        // Raised a little so the crown and button show above the tape.
        <g transform="translate(0 -12)">
          <path d="M34 128C32 80 62 50 100 50C138 50 162 80 160 128Z" />
          <path d="M146 116C170 114 194 120 196 132C197 141 184 146 166 143L120 135Z" />
          <circle cx="100" cy="50" r="6" />
          <path d="M100 52C90 72 88 100 92 128M100 52C118 72 128 98 128 126" fill="none" stroke={LINE} strokeWidth="3" />
          <path d="M34 128H160" fill="none" stroke={LINE} strokeWidth="4" />
        </g>
      ) : null}
    </svg>
  );
}
