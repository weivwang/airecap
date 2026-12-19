/** A decorative horizon for scenes with no daily data. Plain paths also work in next/og. */
export function skyline() {
  const heights = [58, 82, 44, 65, 35, 49, 19, 28, 22, 46, 39, 70, 94, 56, 72, 34];
  let windows = '';
  return (
    <g>
      <path fill="#423977" d="M0 100V38h45V26h16v37h45V44h20v31h60V53h24v24h40V60h40v15h40V42h40V30h28v40h57V15h25v40h20v45Z" />
      {heights.map((height, i) => {
        const x = i * 32 - 5;
        for (let y = 107 - height; y < 99; y += 8) {
          for (let j = 0; j < 4; j++) {
            if ((i * 7 + j * 3 + y * y + j * y) % 11 < 4) windows += `M${x + 4 + j * 7} ${y}h3v3h-3Z`;
          }
        }
        return <path key={i} fill={i % 3 ? '#191942' : '#29265c'} d={`M${x} 100v-${height}h30v${height}Z`} />;
      })}
      <path fill="#ffdc95" d={windows} />
      <path stroke="#897dae" d="M42 18V6M394 6V-6" />
      <path fill="#ff7657" d="M40 4h4v4h-4zM392 -8h4v4h-4z" />
    </g>
  );
}
