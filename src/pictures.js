// Built-in picture set. These are the device's own emoji pictures, drawn into a
// saved PNG, so they work offline and nothing is fetched from outside.
export const PICTURES = {
  'Food & Drink': [['apple', '🍎'], ['banana', '🍌'], ['grapes', '🍇'], ['orange', '🍊'], ['strawberry', '🍓'], ['bread', '🍞'], ['cheese', '🧀'], ['pizza', '🍕'], ['hamburger', '🍔'], ['hot dog', '🌭'], ['french fries', '🍟'], ['cookie', '🍪'], ['cake', '🍰'], ['ice cream', '🍦'], ['candy', '🍬'], ['egg', '🥚'], ['carrot', '🥕'], ['corn', '🌽'], ['milk', '🥛'], ['water', '💧'], ['juice', '🧃'], ['cereal', '🥣'], ['sandwich', '🥪'], ['popcorn', '🍿']],
  People: [['baby', '👶'], ['boy', '👦'], ['girl', '👧'], ['man', '👨'], ['woman', '👩'], ['grandpa', '👴'], ['grandma', '👵'], ['family', '👪'], ['friend', '🧑‍🤝‍🧑'], ['teacher', '🧑‍🏫'], ['doctor', '🧑‍⚕️'], ['police', '👮'], ['firefighter', '🧑‍🚒'], ['me', '🙋']],
  Feelings: [['happy', '😀'], ['sad', '😢'], ['mad', '😠'], ['scared', '😨'], ['tired', '😴'], ['sick', '🤒'], ['silly', '🤪'], ['surprised', '😮'], ['love', '❤️'], ['calm', '😌'], ['excited', '🤩'], ['hurt', '🤕'], ['bored', '😐'], ['proud', '😊']],
  Actions: [['eat', '🍽️'], ['drink', '🥤'], ['sleep', '🛏️'], ['play', '🧸'], ['read', '📖'], ['write', '✍️'], ['run', '🏃'], ['walk', '🚶'], ['jump', '🤸'], ['swim', '🏊'], ['sing', '🎤'], ['dance', '💃'], ['wash', '🧼'], ['help', '🤝'], ['stop', '🛑'], ['go', '🟢'], ['more', '➕'], ['finished', '✅'], ['wait', '⏳'], ['look', '👀'], ['sit', '🪑'], ['open', '📂'], ['give', '🎁'], ['want', '🙏']],
  School: [['book', '📚'], ['pencil', '✏️'], ['crayon', '🖍️'], ['scissors', '✂️'], ['paper', '📄'], ['backpack', '🎒'], ['computer', '💻'], ['paint', '🎨'], ['music', '🎵'], ['math', '🔢'], ['letters', '🔤'], ['clock', '🕒'], ['bus', '🚌'], ['lunch', '🍱'], ['glue', '🧴'], ['ruler', '📏']],
  Places: [['home', '🏠'], ['school', '🏫'], ['park', '🏞️'], ['store', '🏪'], ['hospital', '🏥'], ['playground', '🛝'], ['bathroom', '🚻'], ['library', '📚'], ['beach', '🏖️'], ['farm', '🚜'], ['zoo', '🦁'], ['church', '⛪'], ['restaurant', '🍴'], ['car', '🚗'], ['outside', '🌳'], ['city', '🏙️']],
  Animals: [['dog', '🐶'], ['cat', '🐱'], ['fish', '🐟'], ['bird', '🐦'], ['horse', '🐴'], ['cow', '🐮'], ['pig', '🐷'], ['chicken', '🐔'], ['duck', '🦆'], ['frog', '🐸'], ['bear', '🐻'], ['rabbit', '🐰'], ['mouse', '🐭'], ['lion', '🦁'], ['tiger', '🐯'], ['elephant', '🐘'], ['monkey', '🐵'], ['snake', '🐍'], ['turtle', '🐢'], ['butterfly', '🦋'], ['bug', '🐞'], ['sheep', '🐑']],
  Things: [['ball', '⚽'], ['toy', '🧸'], ['phone', '📱'], ['tv', '📺'], ['shoes', '👟'], ['shirt', '👕'], ['pants', '👖'], ['hat', '🧢'], ['coat', '🧥'], ['cup', '🥤'], ['bed', '🛏️'], ['chair', '🪑'], ['door', '🚪'], ['light', '💡'], ['sun', '☀️'], ['rain', '🌧️'], ['snow', '❄️'], ['tree', '🌳'], ['flower', '🌸'], ['bike', '🚲'], ['train', '🚆'], ['airplane', '✈️'], ['money', '💵'], ['gift', '🎁']],
  Questions: [['what', '❓'], ['where', '🗺️'], ['who', '🧑'], ['when', '📅'], ['why', '🤔'], ['how', '🛠️'], ['which', '👉'], ['how many', '🔢']],
  Other: [['yes', '👍'], ['no', '👎'], ['please', '🙏'], ['thank you', '🙌'], ['hello', '👋'], ['goodbye', '👋'], ['sorry', '😔'], ['good', '⭐'], ['bad', '❌'], ['hot', '🔥'], ['cold', '🧊'], ['big', '🐘'], ['small', '🐜'], ['all done', '🙌'], ['birthday', '🎂'], ['holiday', '🎉']]
};
export function allPictures() { const out = []; for (const [cat, list] of Object.entries(PICTURES)) for (const [name, e] of list) out.push({ cat, name, e }); return out; }
export function bestMatches(word) {
  const w = String(word || '').trim().toLowerCase(); if (!w) return [];
  return allPictures().filter((p) => p.name === w || p.name.split(' ').includes(w) || (w.length >= 3 && p.name.startsWith(w)));
}
export function pictureBlob(emoji, size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${Math.round(size * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.fillText(emoji, size / 2, size * 0.54);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}
