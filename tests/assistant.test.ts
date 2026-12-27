import assert from "node:assert/strict";
import { test } from "node:test";
import { isEmergency, isUnsafeAnswer } from "../src/lib/assistant.ts";

test("danger signs skip the AI", () => {
  for (const q of ["My father fainted in the sun", "she is confused and hot", "He is not responding", "my child stopped sweating", "Someone feels ill from the heat", "is this heatstroke?", "He collapsed at work", "having a seizure", "she passed out", "my baby feels very sick", "my father is feeling very sick", "she felt ill at the market", "feeling unwell", "he is having fits", "My father won't wake up", "she isn’t responding", "he can't breathe", "He cannot breathe well", "grandma is unresponsive", "my son keeps vomiting", "I feel dizzy", "trouble breathing", "she is very sick", "my mum's ill", "he fell sick in the sun", "my baby dont wake up", "he doesnt respond"]) assert.ok(isEmergency(q), q);
  for (const q of ["When can I exercise today?", "Where can I find water?", "Set up an alert for me", "Is Kano hotter than Jos?", "It feels hot", "What outfits are cool?", "Can't I run at noon?", "Will it not cool down tonight?"]) assert.equal(isEmergency(q), false, q);
});
test("doses, medicines and diagnoses are caught", () => {
  for (const a of ["Take 500mg every 6 hours", "Take 2 tablets", "Paracetamol will help", "You have heat stroke", "Give 200 ml", "Try ibuprofen", "Take two tablets of Panadol", "You have heat exhaustion", "You may have heatstroke", "You’re dehydrated", "You probably have sunstroke", "You are suffering from dehydration"]) assert.ok(isUnsafeAnswer(a), a);
  for (const a of ["Run between 6 am and 8 am, when it feels like 31°.", "Drink water often.", "Rest in shade for an hour.", "This helps you avoid dehydration.", "Shade keeps you safe from heat stroke.", "If you have signs of heat stroke, call 112.", "If you are dehydrated, see a health worker.", "Signs of heat stroke are an emergency, so call 112.", "The nearest water point is 2 km away."]) assert.equal(isUnsafeAnswer(a), false, a);
});
