// These highlights follow the two channels in the original 1376 × 768 photograph.
// Finite SVG motion keeps the page still after the entrance. No canvas or frame loop.
const channels = [
  'M1316 -8 C1266 41 1243 136 1257 187 Q1258 241 1172 297 C1130 330 1127 372 1057 355 Q988 320 933 388 Q849 462 919 542 C979 607 1002 685 972 787',
  'M1098 184 Q1065 228 1081 263 Q1096 341 1004 344 Q962 346 922 395 C886 429 866 493 931 550 Q1004 652 966 786',
];

export default function RiverLight() {
  return (
    <div className="hero-art-layer" aria-hidden="true">
      <div className="river-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/glacial-river-dawn.webp"
          alt=""
          width={1376}
          height={768}
          fetchPriority="high"
          decoding="async"
          className="hero-art"
        />
        <svg viewBox="0 0 1376 768" className="river-light" focusable="false">
          <defs>
            <radialGradient id="water-glint">
              <stop stopColor="white" />
              <stop offset=".22" stopColor="#ddf7ff" stopOpacity=".85" />
              <stop offset="1" stopColor="#b3eaff" stopOpacity="0" />
            </radialGradient>
          </defs>
          {channels.map((path, branch) => (
            <g key={path}>
              {[0, 1, 2, 3, 4].map((index) => (
                <g key={index} opacity="0">
                  <ellipse rx={index === 0 ? 23 : 8} ry={index === 0 ? 6 : 3} fill="url(#water-glint)" />
                  <circle r={index === 0 ? 1.8 : 1.1} fill="white" />
                  <animateMotion
                    path={path} rotate="auto" dur="4.6s"
                    begin={`${0.12 + branch * 0.48 + index * 0.13}s`} fill="freeze"
                  />
                  <animate
                    attributeName="opacity" values="0;.8;.3;.95;0" dur="4.6s"
                    begin={`${0.12 + branch * 0.48 + index * 0.13}s`}
                  />
                </g>
              ))}
            </g>
          ))}
        </svg>
      </div>
      <div className="hero-horizon-fade" />
    </div>
  );
}
