// What people say when you ask them about a ticket. Real help desks get their best clues by asking around:
// "is it just you?", "what changed?". People are honest, but not always right: a few of these answers are
// confident guesses that point the wrong way, the way real reports often do.
//
// WITNESS[ticket][person] answers "Has anything changed?". Anyone not listed gives their everyday answer from CHAT.

export const WITNESS = {
  hello: { priya: 'Nothing’s broken today, promise. Have a wander and see how things connect.' },
  'printer-off': {
    hannah: 'I didn’t touch it! Well… I leant on it when I grabbed my pages yesterday. Something clicked.',
    daniel: 'My invoices are stuck in the print queue too. The printer’s screen is black.',
    jonah: 'Printers just hate Mondays. I’d reinstall the driver.',
  },
  'cable-out': {
    tom: 'The cleaner was under my desk with the vacuum at about eight. It’s been “No network” since.',
    aisha: 'Mine’s fine. Tom’s been grumbling since the cleaner left.',
    lena: 'Maybe Tom’s computer caught a virus?',
  },
  'wan-out': {
    ruth: 'An engineer was in the server closet this morning looking for something. I didn’t ask what.',
    tom: 'Odd thing: the shared drive works perfectly for me.',
    priya: 'I bet it’s the Wi-Fi again. It’s always the Wi-Fi.',
  },
  'new-starter': {
    maya: 'The PC came out of the box this morning. There’s a blue cable hanging off the back, but I don’t know where it goes.',
    priya: 'Her desk is the reception one. The old PC used the socket under the counter.',
  },
  printer: {
    daniel: 'A contractor spent all of yesterday afternoon in the closet re-labelling cables on the switch.',
    hannah: 'The printer’s own screen says “Ready” and shows its usual address. It looks perfectly happy.',
    sam: 'Have you tried turning the printer off and on? That usually does it.',
  },
  dns: {
    aisha: 'IT said they “tidied up an old server” last night. That’s all I know.',
    tom: 'The shared drive is fine for me, if that helps.',
    lena: 'The internet is completely dead. I’d ring the internet company straight away.',
  },
  dhcp: {
    ruth: 'The Wi-Fi bars are full but nothing loads. It must be the Wi-Fi in my office.',
    maya: 'My computer’s fine. We’ve all been plugged in since first thing.',
    priya: 'Everyone else got in first this morning. Ruth always arrives last.',
  },
  guest: {
    ruth: 'We had auditors in back in March who needed the client files. Someone set something up for them.',
    visitor: 'I just tapped “Network” on my phone and there were all your folders. I didn’t open anything, honest!',
  },
  files: {
    tom: 'Someone updated the file server over the weekend. It’s been broken since.',
    hannah: 'Weirdly, scanning from the printer straight into the shared folder works fine!',
    grace: 'I reckon the file server’s full. It was always slow.',
  },
  'nas-off': {
    grace: 'There was a power cut overnight. The lights flickered when I came in.',
    tom: 'The printer came back on by itself after the power cut. The file server is just sitting there dark.',
  },
  'wifi-off': {
    ruth: 'I had flight mode on during the train ride. Then I just opened the laptop and came in.',
    priya: 'Everyone else’s Wi-Fi is fine. I’m on it now.',
  },
  'port-shut': {
    aisha: 'The cable’s definitely plugged in. I checked both ends twice.',
    jonah: 'Someone was going round the switch on Friday “turning off sockets nobody uses”.',
    daniel: 'Maybe her cable’s broken? Cables do break.',
  },
  'ap-off': {
    ruth: 'The electrician was up a ladder near the ceiling earlier. He was banging about for ages.',
    maya: 'The Wi-Fi out here in reception works fine.',
    visitor: 'Wi-Fi’s fine for me in reception.',
  },
  'wrong-port': {
    lena: 'I moved my desk round and plugged into the nearest socket. Maybe my password has expired?',
    priya: 'The sockets in the meeting room are for visitors’ laptops. I hope she didn’t use one of those.',
  },
  'wrong-ssid': {
    ruth: 'After the update it asked me to choose a Wi-Fi again. I picked the first one on the list.',
    visitor: 'There are two Wi-Fi names here, Cedar-Staff and Cedar-Guest.',
  },
  'guest-dhcp': {
    maya: 'Visitors keep asking me for the Wi-Fi password. It’s right there on the card!',
    visitor: 'It joins the guest Wi-Fi fine, then says “No internet connection”.',
  },
  'isp-outage': {
    priya: 'The internet company texted something about “works in your area” this morning. I didn’t read it properly.',
    tom: 'The shared drive and the printer are fine.',
  },
  'static-wrong': {
    daniel: 'My nephew typed some numbers into the network settings at the weekend. He said it would be faster.',
    aisha: 'Everything works on my computer.',
  },
  'gateway-typo': {
    maya: 'The old IT company set my computer up by hand. They read the numbers off a sticky note.',
    priya: 'Nobody else has this problem, so it’s something on her computer.',
  },
  'printer-ip': {
    hannah: 'The repair man pressed a lot of buttons on the printer’s screen before he left.',
    daniel: 'The printer says “Ready”. My computer says it can’t find it.',
  },
  'nat-off': {
    marco: 'I clicked a few switches in the firewall last night. One said something about “sharing”. Didn’t look important.',
    grace: 'The shared drive works. It’s only the outside world that’s gone.',
  },
  'dns-off': {
    sam: 'My colleague says pinging 1.1.1.1 works fine. So the internet’s up, right?',
    jonah: 'Even the printer says “not found”. Is the printer broken too?',
  },
  'guest-internet': {
    visitor: 'Your guest Wi-Fi gives my phone an address, but no websites load.',
    maya: 'Someone was tidying up the firewall rules last week.',
  },
  'ap-trunk': {
    maya: 'Someone was “tidying up the switch” on Friday afternoon.',
    visitor: 'I can see Cedar-Guest, and it connects, but nothing ever loads.',
    ruth: 'The staff Wi-Fi in reception is fine on my laptop.',
  },
  'two-problems': {
    jonah: 'I turned the printer off and on like you always say, and unplugged a couple of cables behind the switch. Then I put them back… I think.',
    hannah: 'The printer’s screen is dark again.',
  },
}

// Everyday small talk when someone has nothing to do with the ticket.
export const CHAT = {
  maya: 'Not that I’ve noticed. It’s been a busy morning on the phones.',
  daniel: 'Not that I know of. I’ve been doing invoices all morning.',
  aisha: 'No idea, sorry. I’ve had my head in bank statements.',
  tom: 'Nothing I know about. I’ve been sorting client folders.',
  lena: 'Not that I’ve seen. Payroll day tomorrow, so I’m busy.',
  ruth: 'Not that I know of. I’ve been on calls all morning.',
  visitor: 'I’m just waiting for my meeting, sorry.',
  priya: 'Nothing that I’ve booked in. Let me know if you find something.',
  grace: 'Not that I know of. Tax returns don’t do themselves.',
  sam: 'Haven’t noticed anything. I’ve been in spreadsheets.',
  jonah: 'Me? I haven’t touched anything. This time.',
  hannah: 'Not that I know of.',
  marco: 'Can we talk after my meeting?',
  client1: 'I don’t work here, sorry!',
  client2: 'No idea, I’m just here for the meeting.',
}

/** First person, plain words, for “what still works for you?” */
export const SAY_APP = {
  ledgerly: ['Ledgerly', 'Ledgerly'],
  bank: ['the bank website', 'the bank website'],
  files: ['the shared drive', 'the shared drive'],
  print: ['printing', 'printing'],
  news: ['websites', 'websites'],
}
