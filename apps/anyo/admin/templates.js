const b = (id, type, title, more = {}) => ({ id: 'b' + id, type, title, ...more });
export const TEMPLATES = [
  { name: 'Event RSVP', about: 'Headcount, meals and guests', doc: { title: 'You’re invited', intro: 'Let us know if you can make it.', blocks: [
    b('rname', 'short', 'Your name', { required: true }), b('rcome', 'choice', 'Will you be there?', { options: ['Yes, count me in', 'Sorry, I can’t'], required: true }),
    b('rmany', 'number', 'How many are coming, including you?', { required: true, logic: { rules: [{ q: 'brcome', op: 'has', value: 'yes' }] } }),
    b('rfood', 'checks', 'Anything we should know about food?', { options: ['Vegetarian', 'Halal', 'No seafood', 'No nuts'], other: true, logic: { rules: [{ q: 'brcome', op: 'has', value: 'yes' }] } }),
    b('rnote', 'long', 'A message for the hosts')], settings: { submit: 'Send RSVP', thanksTitle: 'Got it, salamat!', thanksText: 'We’ve saved your reply.' } } },
  { name: 'Order form', about: 'Items, pickup and payment proof', doc: { title: 'Order form', intro: 'Place your order here and we’ll confirm by text.', blocks: [
    b('oname', 'short', 'Name', { required: true }), b('ofone', 'phone', 'Mobile number', { required: true }), b('oitem', 'checks', 'What would you like?', { options: ['Box of 6', 'Box of 12', 'Party tray'], required: true }), b('omore', 'long', 'Quantities and flavours'),
    b('opage', 'page', 'Pickup or delivery'), b('ohow', 'choice', 'How will you get it?', { options: ['Pickup', 'Delivery'], required: true }), b('oaddr', 'long', 'Delivery address', { required: true, logic: { rules: [{ q: 'bohow', op: 'is', value: 'Delivery' }] } }),
    b('odate', 'date', 'Date needed', { required: true }), b('oproof', 'file', 'Proof of payment', { help: 'A screenshot of your GCash or bank transfer.' })], settings: { submit: 'Place order' } } },
  { name: 'Feedback', about: 'Ratings with a follow-up', doc: { title: 'How did we do?', intro: 'It takes about a minute.', blocks: [
    b('fstar', 'rating', 'Rate your experience', { required: true }), b('fwrong', 'long', 'What went wrong?', { logic: { rules: [{ q: 'bfstar', op: 'lt', value: '4' }] } }), b('flike', 'checks', 'What did you like?', { options: ['Service', 'Quality', 'Price', 'Speed'], other: true }),
    b('fnps', 'scale', 'How likely are you to recommend us?', { min: 0, max: 10, minLabel: 'Not likely', maxLabel: 'Very likely' }), b('fmail', 'email', 'Email, if you’d like a reply')] } },
  { name: 'Research survey', about: 'Consent first, then questions', doc: { title: 'Research survey', intro: 'Thank you for considering this study.', blocks: [
    b('scons', 'choice', 'I am 18 or older and agree to take part. I can stop at any time.', { options: ['I agree', 'I do not agree'], required: true }),
    b('spage', 'page', 'About you', { logic: { rules: [{ q: 'bscons', op: 'is', value: 'I agree' }] } }), b('sage', 'select', 'Age group', { options: ['18–24', '25–34', '35–44', '45–59', '60 and over'], required: true }), b('swork', 'short', 'Occupation'),
    b('spag2', 'page', 'Your experience', { logic: { rules: [{ q: 'bscons', op: 'is', value: 'I agree' }] } }), b('sagre', 'scale', 'I feel heard by local decision-makers.', { required: true, minLabel: 'Strongly disagree', maxLabel: 'Strongly agree' }), b('swhy', 'long', 'Why do you say so?')] } },
];
