/** Demo-only data for /demo. Never touches the store or sends email. */

export type Kind = "yes" | "no" | "unclear" | "auto" | "optout";
export interface DemoReply { name: string; vip?: boolean; text: string; kind: Kind; plus?: number; diet?: string[]; clarified?: boolean }

export const DEMO_EVENT = { code: "EV-DEMO", name: "Basil & Brass Midsummer Gala", capacity: 24 };

export const DEMO_REPLIES: DemoReply[] = [
  { name: "Aarav Mehta", text: "Yes! Count me in, and I'm bringing my wife too 🙂", kind: "yes", plus: 1 },
  { name: "Priya Nair", text: "So sorry, I'm travelling that week. Have fun!", kind: "no" },
  { name: "Rohan Iyer", text: "yes + 2 kids, one of them is vegetarian", kind: "yes", plus: 2, diet: ["vegetarian"] },
  { name: "Kabir Shah", text: "Maybe? Depends on work…", kind: "unclear" },
  { name: "Ananya Rao", text: "Wouldn't miss it. Vegan food please!", kind: "yes", diet: ["vegan"] },
  { name: "Neha Gupta", text: "Out of office until Monday. For urgent matters contact…", kind: "auto" },
  { name: "Vikram Singh", text: "can't make it, sorry", kind: "no" },
  { name: "Isha Patel", text: "yes yes yes 🎉 +1, and I have a nut allergy", kind: "yes", plus: 1, diet: ["nut allergy"] },
  { name: "Dev Malhotra", text: "Family of four is coming!", kind: "yes", plus: 3 },
  { name: "Arjun Das", text: "Please stop emailing me.", kind: "optout" },
  { name: "Sara Thomas", text: "I'll be there with my partner. Jain food if possible", kind: "yes", plus: 1, diet: ["jain"] },
  { name: "Kabir Shah", text: "Update: work sorted, I'm in!", kind: "yes", clarified: true },
  { name: "Zoya Khan", text: "Yes, +1. Halal for both of us please", kind: "yes", plus: 1, diet: ["halal", "halal"] },
  { name: "Tara Menon", text: "Can't, it's my sister's wedding 💍", kind: "no" },
  { name: "Rahul Verma", text: "See you there 🙌", kind: "yes" },
  { name: "Nikhil Joshi", text: "Coming with 2 friends, we eat eggs but no meat", kind: "yes", plus: 2, diet: ["eggetarian"] },
  { name: "Omar Siddiqui", text: "Three of us, can't wait!", kind: "yes", plus: 2 },
  { name: "Leela Pillai", text: "Yes, dairy-free please", kind: "yes", diet: ["dairy-free"] },
  { name: "Fatima Sheikh", vip: true, text: "Delighted to join. Bringing Imran. Halal please.", kind: "yes", plus: 1, diet: ["halal"] },
  { name: "Kavya Reddy", text: "hmm will try", kind: "unclear" },
  { name: "Meera Kapoor", vip: true, text: "Of course! Gluten-free for me, Raj is joining", kind: "yes", plus: 1, diet: ["gluten-free"] },
  { name: "Aditya Kumar", text: "Me + 1, no restrictions", kind: "yes", plus: 1 },
];
