export function EmptyTray({ clear }: { clear: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 184 128" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="91" cy="114" rx="75" ry="5" fill="#eee7db" />
    <g stroke="#68704b" strokeWidth="1.5">
      <path d="M47 104Q30 85 29 60M32 77Q23 72 15 71M36 87L42 70" />
      <path fill="#a6ad83" d="M29 67Q19 61 23 48Q33 55 29 67ZM27 75Q16 76 10 66Q23 65 27 75ZM38 80Q35 68 45 62Q47 75 38 80Z" />
    </g>
    <g stroke="#70442d" strokeWidth="1.8">
      <path fill="#b77b50" d="M36 85L51 51Q52 48 56 48H130Q134 48 135 51L149 85V109H36Z" />
      <rect x="55" y="25" width="72" height="73" rx="4" transform="rotate(-9 91 61)" fill="#efd4aa" />
      <g transform="rotate(6 96 59)">
        <rect x="63" y="17" width="72" height="80" rx="4" fill="#fffcf4" />
        <path d="M74 29H109M74 35H94" stroke="#b9a48b" />
        <path d="M92 55V51a7 7 0 0 1 14 0V55" />
        <path d="M84 54H114L117 77H81Z" fill="#e5bf91" />
        <path d="M92 58V53a7 7 0 0 1 14 0V58M85 70L89 74M112 70L108 74" />
      </g>
      <path d="M35 84Q35 80 39 80H70C76 80 74 90 82 90H104C112 90 110 80 116 80H146Q150 80 150 84V107Q150 113 144 113H41Q35 113 35 107Z" fill="#d9a371" />
      <path d="M42 106H141M44 88H58" stroke="#f7d9af" />
    </g>
    {clear && <g strokeWidth="2">
      <circle cx="144" cy="92" r="21" fill="#59633e" stroke="white" strokeWidth="4" />
      <path d="M135 92L141 98L153 85" stroke="white" strokeWidth="3" />
    </g>}
  </svg>;
}
