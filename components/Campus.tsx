const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Windows({
  x,
  y,
  n,
  gap = 38,
}: {
  x: number;
  y: number;
  n: number;
  gap?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {range(n).map((i) => (
        <g key={i} transform={`translate(${i * gap} 0)`}>
          <path
            d="M0 32V8a9 9 0 0 1 18 0v24"
            fill="#3459aa"
            stroke="#fff9eb"
            strokeWidth="3"
          />
          <path d="M3 30V10H16V30" fill="#739de7" />
          <path d="M9 0V32M0 10H18M0 22H18" stroke="#edf6ff" strokeWidth="2" />
          <path d="M-4 33h26" stroke="#fff" strokeWidth="4" />
        </g>
      ))}
    </g>
  );
}
function Wing() {
  return (
    <g>
      <path d="M52 247h400v150H52z" fill="#f6d5a6" />
      <path d="M52 254h400v10H52zM52 313h400v6H52z" fill="#e8b38a" />
      <path d="M40 252l24-46h357l33 46" fill="#4573ce" />
      <path d="M65 206h356M42 251h410" stroke="#244b99" strokeWidth="6" />
      <path d="M44 256h410M52 312h400" stroke="#fff6df" strokeWidth="6" />
      {[271, 330].map((y) => (
        <Windows key={y} x={90} y={y} n={10} gap={36} />
      ))}
      <path d="M244 232h114v161H244z" fill="#fff1d2" />
      <path d="M352 225l25 9v157h-25z" fill="#dca583" />
      <path d="M230 234l68-54 70 54" fill="#254f9c" />
      <path d="M238 234l60-46 60 46" fill="#fff3d8" />
      <path d="M258 230l40-31 40 31" fill="#e2ae86" />
      <circle
        cx="298"
        cy="218"
        r="8"
        fill="#4369a8"
        stroke="white"
        strokeWidth="4"
      />
      <path d="M236 239h126M236 307h126" stroke="#ce906a" strokeWidth="6" />
      {[257, 324].map((y) => (
        <Windows key={y} x={256} y={y} n={3} gap={33} />
      ))}
    </g>
  );
}
function Tree({ x, y, h, i }: { x: number; y: number; h: number; i: number }) {
  const [light, dark] = [
    ["#65c4a5", "#319a91"],
    ["#3caaa0", "#207f86"],
    ["#82cf98", "#40a888"],
    ["#377fa4", "#225d8d"],
    ["#436fb0", "#284f91"],
  ][i];
  return (
    <g transform={`translate(${x} ${y}) scale(${h / 150})`}>
      <path d="M0-20C-65-21-26-151 0-151S65-20 0-20" fill={light} />
      <path
        d="M0-20C-45-20-37-97-9-142C-20-85-2-43 29-54Q22-19 0-20"
        fill={dark}
      />
      <path
        d="M0 0v-102M0-50l-19-27M0-72l15-20"
        stroke="#225582"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}
export default function Campus() {
  return (
    <svg
      className="campus"
      viewBox="0 0 1440 450"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <g id="cloud" fill="white">
          <path d="M0 0q2-18 32-16c0-28 32-44 54-30 22-61 103-41 102 8q38-5 43 22 29-2 37 16Z" />
        </g>
        <g
          id="bird"
          fill="none"
          stroke="#345692"
          strokeWidth="3"
          strokeLinecap="round"
        >
          <path d="M0 0q10 0 15 9Q20-3 34-5" />
        </g>
        <g id="bush">
          <path d="M0 0Q0-29 25-30Q35-65 71-52Q107-100 136-45Q170-51 176-15Q192-27 202 0Z" />
        </g>
      </defs>
      <circle cx="1014" cy="158" r="96" fill="#ffda83" />
      <g opacity=".86">
        <use href="#cloud" transform="translate(-32 105) scale(1.14)" />
        <use href="#cloud" transform="translate(247 165) scale(.62)" />
        <use href="#cloud" transform="translate(870 136) scale(.52)" />
        <use href="#cloud" transform="translate(1100 91) scale(1.08)" />
        <use href="#cloud" transform="translate(1240 160) scale(.56)" />
      </g>
      <g>
        <use href="#bird" transform="translate(378 60) rotate(-10)" />
        <use href="#bird" transform="translate(428 92) scale(.68)" />
        <use
          href="#bird"
          transform="translate(1170 11) rotate(12) scale(.85)"
        />
        <use href="#bird" transform="translate(1126 31) scale(.6)" />
      </g>
      <path
        d="M0 158Q110 123 260 218T600 250Q986 300 1220 193T1440 168V450H0"
        fill="#b1d9fb"
      />
      <path
        d="M0 194Q176 157 369 274Q918 345 1191 237Q1330 190 1440 225V450H0"
        fill="#8fc4e7"
      />
      {range(13).map((i) => (
        <use
          key={i}
          href="#bush"
          x={i * 120 - 50}
          y={319 + (i % 3) * 11}
          fill="#69b4c3"
        />
      ))}
      {[-1, 1].map((n) => (
        <g key={n} transform={`translate(720 0) scale(${n} 1)`}>
          <Wing />
        </g>
      ))}
      <g>
        <path d="M662 247V118h116v129" fill="#ffe4b8" />
        <path d="M762 117h17v120h-17z" fill="#e1aa82" />
        <path d="M720 71V-8" stroke="#24497f" strokeWidth="4" />
        <path
          d="M722-6c24-10 38 15 69 3l-9 16 9 17c-31 10-48-13-69-4"
          fill="#ff735e"
        />
        <path d="M654 119l31-51 14-4 21-29 20 29 16 5 32 50" fill="#305cb2" />
        <path d="M673 114l24-44h47l19 44" fill="#487fdf" />
        <path d="M650 117h140" stroke="#193f82" strokeWidth="9" />
        <path d="M656 125h128M660 195h118" stroke="#fff6e2" strokeWidth="7" />
        <circle
          cx="720"
          cy="159"
          r="28"
          fill="#fffdf4"
          stroke="#254f97"
          strokeWidth="5"
        />
        {range(12).map((i) => (
          <path
            key={i}
            d="M720 136v4"
            transform={`rotate(${30 * i} 720 159)`}
            stroke="#35578b"
            strokeWidth="2"
          />
        ))}
        <path
          d="M710 152l10 7 11-13"
          stroke="#214683"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M594 274h252v127H594z" fill="#e2aa80" />
        <path d="M568 272l152-85 152 85" fill="#234e99" />
        <path d="M585 272l135-74 135 74" fill="#ffedca" />
        <path d="M614 268l106-58 106 58" fill="#e5b084" />
        <path d="M602 274h236v17H602z" fill="#fff0d3" />
        <path
          d="M685 395v-55a35 35 0 0 1 70 0v55"
          fill="#214685"
          stroke="#fff1d4"
          strokeWidth="6"
        />
        <path d="M720 308v85m-35-52h70" stroke="#7fa7df" strokeWidth="4" />
        <Windows x={629} y={319} n={1} />
        <Windows x={792} y={319} n={1} />
        {[607, 660, 762, 815].map((x) => (
          <g key={x} transform={`translate(${x} 291)`}>
            <path d="M0 0h18v99H0" fill="#fff6dc" />
            <path d="M12 0h6v99h-6" fill="#f4d3a5" />
            <path d="M-4 3h26M-4 94h26" stroke="white" strokeWidth="8" />
          </g>
        ))}
        <path d="M583 274h274M591 389h258" stroke="#fff9ea" strokeWidth="8" />
        <path d="M584 398h272M575 405h290" stroke="#759acc" strokeWidth="7" />
      </g>
      <path
        fill="#7bcc9f"
        d="M0 361Q601 365 674 406H766Q1100 356 1440 370V450H0"
      />
      <path d="M670 406h100l115 44H555" fill="#ffe7bb" />
      {[-1, 1].map((n) => (
        <g key={n} transform={`translate(720 0) scale(${n} 1)`}>
          {[
            [202, 391, 116, 2],
            [465, 382, 173, 1],
            [531, 410, 216, 0],
            [609, 422, 191, 2],
            [668, 413, 290, 1],
            [729, 412, 335, 3],
            [332, 389, 85, 0],
          ].map(([x, y, h, i]) => (
            <Tree key={x} x={x} y={y} h={n === 1 ? h : h * 0.92} i={i} />
          ))}
          {range(5).map((i) => (
            <use
              key={i}
              href="#bush"
              transform={`translate(${135 + i * 133} ${408 + i * 5}) scale(1 ${0.46 + 0.17 * i})`}
              fill={i % 2 ? "#2d968a" : "#389e8e"}
            />
          ))}
          <path d="M80 450Q267 407 450 413T740 365V450" fill="#217e83" />
          {range(3).map((i) => (
            <use
              key={i}
              href="#bush"
              x={329 + i * 138}
              y={464 - i * 14}
              fill={i === 2 ? "#194773" : "#235888"}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
