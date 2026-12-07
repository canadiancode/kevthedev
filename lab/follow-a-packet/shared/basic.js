// Basic level: the same journey for people with little or no tech background.
// Everyday words, one analogy per step, a "why it matters" line and a tiny glossary.
// The facts match journey.js; only the vocabulary changes.

// The machines, in plain words.
export const NODE_PLAIN = {
  laptop: { label: 'Your laptop', sub: 'where you are' },
  router: { label: 'Your Wi-Fi router', sub: 'the doorway out of your home' },
  isp: { label: 'Your internet provider', sub: 'the company you pay for internet' },
  ixp: { label: 'Internet exchange', sub: 'where networks meet' },
  resolver: { label: 'Address lookup (1.1.1.1)', sub: 'the internet’s directory assistance' },
  root: { label: 'Top-level directory', sub: 'knows who runs .com, .site …' },
  tld: { label: '.site directory', sub: 'knows who runs each .site name' },
  auth: { label: 'kevthedev.site’s directory', sub: 'gives the official answer' },
  edge: { label: 'Website server', sub: 'a computer in Toronto with the site' },
}

// The packet layers as nested envelopes, outermost first.
export const LAYER_PLAIN = {
  Ethernet: { name: 'Hand-off label', line: 'Who carries it on the next short stretch of the trip.' },
  ARP: { name: 'Shout-out', line: '“Whoever is the router, please tell me who you are.”' },
  IPv4: { name: 'Address label', line: 'Who sent it, and where it’s finally going.' },
  UDP: { name: 'Quick-note stamp', line: 'Fast, no tracking. Fine for one small question.' },
  TCP: { name: 'Tracked-parcel stamp', line: 'Every piece is numbered, and anything lost is sent again.' },
  TLS: { name: 'Locked box', line: 'Scrambled so only your browser and the website can open it.' },
  DNS: { name: 'Phone-book question', line: '“What’s the number for kevthedev.site?”' },
  'HTTP/2': { name: 'The request', line: '“Please send me the homepage.”' },
}

// Per-step overrides for what the innermost envelope means in that step.
export const LAYER_PLAIN_STEP = {
  'dns-ans': { DNS: { name: 'Phone-book answer', line: '“kevthedev.site is at 198.51.100.24.”' } },
  recurse: { DNS: { name: 'Phone-book question', line: 'The lookup service asking kevthedev.site’s own directory.' } },
  response: {
    'HTTP/2': { name: 'The reply', line: '“Here you go: the homepage, compressed.”' },
    TLS: { name: 'Locked box', line: 'Still scrambled. Only your browser can open it.' },
  },
}

export const BASIC = {
  enter: {
    title: 'You ask for a website',
    story: 'You typed kevthedev.site and pressed Enter. Before anything leaves your laptop, the browser checks whether it already has a recent copy of the page saved. It doesn’t, so it gets ready to fetch it from the internet.',
    analogy: 'Like checking the fridge before going to the shop.',
    why: 'Saved copies are why sites you visit often can load almost instantly.',
    words: [['Browser', 'The app you use to visit websites, like Chrome or Safari.'], ['Web address', 'A website’s full name, like https://kevthedev.site.']],
  },
  stub: {
    title: 'Looking up the website’s number',
    story: 'Computers don’t find each other by name. They use numbers called IP addresses. Your laptop checks its own memory for kevthedev.site’s number, comes up empty, and decides it has to ask someone.',
    analogy: 'Like knowing a friend’s name but not their phone number, so you check your contacts first.',
    why: 'Every website visit starts with turning a name into a number.',
    words: [['IP address', 'A number that identifies a computer on the internet, like a phone number.'], ['DNS', 'The internet’s phone book: it turns names into numbers.']],
  },
  arp: {
    title: 'Finding the router',
    story: 'To send anything outside your home, your laptop has to hand it to your Wi-Fi router. It knows the router’s address but not which device on the Wi-Fi that is, so it calls out to every device: “Who is the router?” The router answers.',
    analogy: 'Like asking a full room “Which one of you is Sam?” and Sam raising a hand.',
    why: 'Your laptop remembers the answer, so it only needs to ask once in a while.',
    words: [['Router', 'The box that connects the devices in your home to the internet.'], ['MAC address', 'A device’s built-in hardware ID, used for delivery inside your home network.']],
  },
  'dns-out': {
    title: 'The question is sent',
    story: 'Your laptop writes a tiny question, “What’s the number for kevthedev.site?”, and sends it to a free lookup service at 1.1.1.1. The question is wrapped in several envelopes, each with its own job. The outermost one only says “give this to the router”.',
    analogy: 'Like a letter in an envelope addressed to the post office, inside a bag labelled for your building’s mailroom.',
    why: 'Each envelope does one job, so every device along the way only reads the one meant for it.',
    words: [['Packet', 'A small chunk of data sent across a network, like one envelope in the mail.'], ['1.1.1.1', 'A free, public address-lookup service.']],
  },
  nat: {
    title: 'The router swaps the return address',
    story: 'Every device in your home shares one public internet address. The router replaces your laptop’s private, in-home return address with your home’s public one, and writes the swap in a notebook. When the answer comes back, the notebook tells it which device to deliver it to.',
    analogy: 'Like the front desk of an apartment building: mail goes out with the building’s address, and the desk knows which unit to bring replies to.',
    why: 'This is how every phone, laptop and TV in your home can share one internet connection.',
    words: [['Public address', 'Your home’s address on the internet.'], ['Private address', 'An address that only works inside your home.'], ['NAT', 'The router’s address swapping.']],
  },
  isp: {
    title: 'Across your internet provider',
    story: 'Your internet provider’s network passes the packet from computer to computer. Each one only reads the destination and points it the right way. The 1.1.1.1 lookup service exists in hundreds of cities at once, and the network delivers you to the nearest one, here in Toronto.',
    analogy: 'Like highway signs: each interchange just points you toward your destination. Nobody plans the whole route.',
    why: 'Getting there takes about 4 thousandths of a second.',
    words: [['Internet provider', 'The company you pay for internet access (also called an ISP).'], ['Internet exchange', 'A building where many networks plug into each other to swap traffic.']],
  },
  recurse: {
    title: 'Asking around for the answer',
    story: 'The lookup service doesn’t know kevthedev.site’s number yet either, so it asks in order. First a top-level directory, which points to whoever runs names ending in .site. Then the .site directory, which points to kevthedev.site’s own directory. That last one gives the real answer.',
    analogy: 'Like asking a building’s reception which floor a company is on, then asking that floor’s front desk which office.',
    why: 'Answers get remembered for a while, so the next person who asks gets an instant reply.',
    words: [['Domain name', 'A website’s human-friendly name, like kevthedev.site.'], ['Nameserver', 'A computer whose job is answering “what’s the number for this name?”']],
  },
  'dns-ans': {
    title: 'The answer comes back',
    story: 'The answer, 198.51.100.24, travels back the same way. Your router checks its notebook, sees the answer belongs to your laptop, and hands it over. Now your browser knows where the website lives.',
    analogy: 'Like directory assistance reading you the phone number you asked for.',
    why: 'Your laptop keeps this number for 5 minutes, so it won’t need to ask again right away.',
    words: [['Cache', 'A saved copy of an answer, kept so it doesn’t need to be fetched again.']],
  },
  syn: {
    title: 'Saying hello to the website',
    story: 'Before asking for the page, your laptop and the website’s server make sure they can hear each other: “Hello?” “Hello, I hear you.” “Great, I hear you too.” From now on, they number everything they send so nothing gets lost or mixed up.',
    analogy: 'Like a phone call: you don’t start talking until you know someone picked up.',
    why: 'This is what makes sure the page arrives complete, even if a piece goes missing on the way.',
    words: [['Server', 'A computer that stores a website and sends it to visitors.'], ['Connection', 'An agreed, ongoing conversation between two computers.']],
  },
  tls: {
    title: 'Agreeing on a secret code',
    story: 'Next, your laptop and the server set up a secret code, so nobody in between can read or change what they send. Your laptop sends its half of the ingredients for a shared secret key. The server will send the other half.',
    analogy: 'Like two people each mixing a secret paint colour into a shared one. Anyone watching sees what gets passed back and forth, but can’t work out the final mix.',
    why: 'This is the padlock you see next to the address in your browser.',
    words: [['Encryption', 'Scrambling data so only the intended reader can unscramble it.'], ['HTTPS', 'The secure version of the web, which uses this encryption.']],
  },
  cert: {
    title: 'The website shows its ID',
    story: 'The server sends its half of the secret, plus an ID card called a certificate. A trusted organisation signed it to vouch that this server really is kevthedev.site. Your browser checks the signature, the name and the expiry date. If anything were wrong, you’d see a warning page instead of the site.',
    analogy: 'Like a passport: issued by an authority you trust, with a name and an expiry date anyone can check.',
    why: 'It stops impostors from pretending to be a website you trust.',
    words: [['Certificate', 'A website’s digital ID card.'], ['Certificate authority', 'An organisation trusted to issue those ID cards.']],
  },
  get: {
    title: 'Asking for the page',
    story: 'Now your browser sends the actual request: “Please send me the homepage of kevthedev.site.” It travels inside the locked box, so anyone along the way sees only scrambled data.',
    analogy: 'Like a sealed order slip that only the shop can open.',
    why: 'Your Wi-Fi and internet provider can see which website you’re talking to, but not which page you asked for or what’s on it.',
    words: [['HTTP', 'The language browsers and websites use to ask for and send pages.'], ['Request', 'The message asking the website for something.']],
  },
  edge: {
    title: 'The server finds the page',
    story: 'The request arrives at a data centre in Toronto. One of many machines picks it up, unlocks it, and finds a ready-made copy of the page in its memory, so it can reply straight away.',
    analogy: 'Like a shop that keeps its bestsellers on the front counter instead of in the warehouse.',
    why: 'Keeping copies close to visitors is why big websites feel fast wherever you are.',
    words: [['Data centre', 'A building full of servers.'], ['CDN', 'A network of servers in many cities that keep copies of websites close to visitors.']],
  },
  response: {
    title: 'The page is sent back',
    story: 'The server sends the page back: compressed to make it smaller, locked in the same secret box, and split into many numbered packets. Your laptop uses the numbers to put them back in order, and asks again for any that go missing.',
    analogy: 'Like a flat-pack bookshelf shipped in numbered boxes. If box 3 doesn’t arrive, you ask for box 3 again.',
    why: '“200 OK” is the server’s way of saying “here you go, all good”.',
    words: [['Compression', 'Shrinking data so it travels faster.'], ['200 OK', 'The code a website sends when a request worked.']],
  },
  unnat: {
    title: 'Delivered to your laptop',
    story: 'Your router checks its notebook again, puts your laptop’s in-home address back on each packet, and sends them over Wi-Fi. Your laptop collects them and passes the page to the browser.',
    analogy: 'Like the front desk bringing a parcel up to the right apartment.',
    why: 'The notebook entry stays while the connection is in use, so the rest of the page arrives the same way.',
    words: [['Wi-Fi', 'The radio link between your devices and your router.']],
  },
  render: {
    title: 'The page appears',
    story: 'Your browser unpacks the page, reads it, fetches the pictures and styles it needs over the same secure connection, and draws it on your screen. Everything you just watched took about a tenth of a second.',
    analogy: 'Like flat-pack furniture: the instructions arrive first, then it gets assembled in front of you.',
    why: 'The next visit is even faster: your laptop remembers the address and can reuse the secure connection.',
    words: [['Rendering', 'Turning a page’s code into what you see on screen.']],
  },
}

export const LEVELS = [
  { id: 'basic', label: 'Basic', hint: 'everyday words, no tech background needed' },
  { id: 'standard', label: 'Standard', hint: 'the real terms, explained' },
  { id: 'engineer', label: 'Engineer', hint: 'the details a network engineer would want' },
]
