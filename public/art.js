function random(seed) {
  return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
}
function stars(seed, count=65) {
  const r=random(seed); let s='';
  for(let i=0;i<count;i++) {const x=(r()*600).toFixed(1),y=(r()*350).toFixed(1),z=(r()*1.5+.35).toFixed(1);s+=`<circle cx="${x}" cy="${y}" r="${z}" fill="#fff" opacity="${(.18+r()*.6).toFixed(2)}"/>`;}
  return s;
}
const defs=`<defs>
  <radialGradient id="sun" cx="32%" cy="28%"><stop stop-color="#fff5a8"/><stop offset=".35" stop-color="#ffc75f"/><stop offset=".72" stop-color="#ff8644"/><stop offset="1" stop-color="#e44b41"/></radialGradient>
  <radialGradient id="planet" cx="28%" cy="25%"><stop stop-color="#c6fff0"/><stop offset=".38" stop-color="#57d8c6"/><stop offset=".76" stop-color="#2787a0"/><stop offset="1" stop-color="#274e82"/></radialGradient>
  <radialGradient id="saturn" cx="30%" cy="25%"><stop stop-color="#fff0c8"/><stop offset=".42" stop-color="#f5b888"/><stop offset=".75" stop-color="#be6b70"/><stop offset="1" stop-color="#6c477c"/></radialGradient>
  <linearGradient id="night" x2="1" y2="1"><stop stop-color="#211743"/><stop offset=".55" stop-color="#443074"/><stop offset="1" stop-color="#7846a7"/></linearGradient>
  <radialGradient id="glow"><stop stop-color="#ffbf59" stop-opacity=".8"/><stop offset="1" stop-color="#ff8e4c" stop-opacity="0"/></radialGradient>
  <clipPath id="sunclip"><circle cx="290" cy="158" r="68"/></clipPath>
  <clipPath id="satclip"><circle cx="459" cy="245" r="39"/></clipPath>
</defs>`;
function space() {
  let bands=''; const r=random(84);
  for(let i=0;i<32;i++) {let y=88+i*4;bands+=`<path d="M210 ${y} Q270 ${y-15+r()*20} 370 ${y+8}" fill="none" stroke="${i%2?'#ffde75':'#f46634'}" stroke-width="${1+r()*3}" opacity=".23"/>`;}
  return `${defs}<rect width="600" height="350" fill="url(#night)"/>${stars(9)}
  <g fill="none" stroke="#d5b9ff" opacity=".25" transform="rotate(-20 300 175)">
    <ellipse cx="300" cy="175" rx="115" ry="49"/><ellipse cx="300" cy="175" rx="175" ry="77"/><ellipse cx="300" cy="175" rx="243" ry="112"/><ellipse cx="300" cy="175" rx="307" ry="151"/>
  </g><circle cx="290" cy="158" r="112" fill="url(#glow)" opacity=".6"/>
  <circle cx="290" cy="158" r="68" fill="url(#sun)"/><g clip-path="url(#sunclip)">${bands}</g>
  <circle cx="151" cy="225" r="23" fill="url(#planet)"/><path d="M137 212q19 1 21 9t-6 10l-12-5-7-10zM159 231l12 4-9 10-8-4z" fill="#91d5ad" opacity=".8"/>
  <g transform="rotate(-19 459 245)"><ellipse cx="459" cy="245" rx="77" ry="17" fill="none" stroke="#f3bb91" stroke-width="10"/><circle cx="459" cy="245" r="39" fill="url(#saturn)"/><g clip-path="url(#satclip)" stroke="#ffe2ad" opacity=".32" fill="none" stroke-width="4"><path d="M413 228q44 12 92 0M413 240q44 12 92 0M413 251q44 12 92 0"/></g><path d="M382 245q0 17 77 17t77-17" fill="none" stroke="#f8c998" stroke-width="7"/></g>
  <circle cx="395" cy="66" r="13" fill="url(#planet)"/><circle cx="79" cy="133" r="7" fill="url(#saturn)"/>
  <path d="M532 91h14m-7-7v14M112 70h10m-5-5v10" stroke="#f9dcad" stroke-width="1.5" opacity=".8"/>`;
}
function dino() {
  return `<rect width="600" height="350" fill="#335d53"/><circle cx="435" cy="92" r="62" fill="#f2cb77"/><path d="M0 235l100-90 72 62 81-104 117 112 78-72 152 98v109H0z" fill="#487567"/><path d="M0 262q120-34 235-9t365-14v111H0z" fill="#24493f"/>
  <path d="M102 222q70-12 103-45l43-40 80-8 43-34 45-7 30 18-12 19-44 2-23 23-25 46-33 20-6 54h-23l-5-48-47-5-21 49h-22l6-60q-50 23-109 16z" fill="#9cc78c" stroke="#203e36" stroke-width="5"/><path d="M348 153l31 10-5 23 14 9" fill="none" stroke="#203e36" stroke-width="9" stroke-linecap="round"/><circle cx="413" cy="105" r="5" fill="#18352d"/><path d="M420 119l17-4" stroke="#203e36" stroke-width="4"/>`;
}
function egypt() {
  return `<rect width="600" height="350" fill="#c58458"/><circle cx="439" cy="87" r="52" fill="#ffd49a"/><path d="M0 220q180-40 340 0t260-5v135H0z" fill="#dfaa70"/>
  <path d="M92 250l151-174 112 174z" fill="#f0c48b"/><path d="M243 76l112 174H231z" fill="#a96b47"/>
  <path d="M330 260l83-111 91 111z" fill="#eac18a"/><path d="M413 149l91 111h-75z" fill="#ac7350"/>
  <path d="M0 283q180-30 320 5t280-6v68H0z" fill="#c18a58"/><g stroke="#ae7850" opacity=".6" stroke-width="3"><path d="M130 205h112m-95-22h98m-80-21h80m-57-25h57"/></g>`;
}
function volcano() {
  return `<rect width="600" height="350" fill="#573b54"/><circle cx="438" cy="88" r="47" fill="#efb37a"/><path d="M0 270l110-78 90 43 90-149 137 144 87-48 86 82v86H0z" fill="#42364a"/><path d="M290 86L175 280h277z" fill="#73505a"/><path d="M290 86l-24 57 23-12 18 42 17-11 38 57-40-99z" fill="#f98a59"/><path d="M290 86l-9-24-34-15 18-23 42 9 23 27-16 20z" fill="#bd8a83" opacity=".8"/><path d="M0 284q150-30 300 4t300-13v75H0z" fill="#342e40"/>`;
}
function discovery() {
  return `<rect width="600" height="350" fill="#4e5882"/><circle cx="450" cy="84" r="60" fill="#a9a8f1"/><g transform="rotate(-10 300 175)"><rect x="170" y="56" width="260" height="235" rx="14" fill="#e6d9fc"/><rect x="190" y="79" width="220" height="63" rx="7" fill="#8777d2"/><path d="M195 166h180m-180 22h205m-205 22h142m-142 22h180m-180 22h120" stroke="#9d8bd2" stroke-width="8" stroke-linecap="round"/></g>`;
}
export function artwork(type, hero=false) {
  const shapes={space,dino,egypt,volcano,discovery};
  const content=(shapes[type]??space)();
  return `<svg class="artwork ${hero?'hero-artwork':''}" viewBox="0 0 600 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${content}</svg>`;
}
