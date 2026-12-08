import test from "node:test";
import assert from "node:assert/strict";
import {
  courseDescriptionText,
  descriptionStartsWithHeading,
  outcomeLeadIns,
  splitOutcomes,
} from "../src/features/recorded-courses/model/courseText.js";

test("a generic first-line heading is left out of course descriptions, and real text is kept", () => {
  assert.equal(
    courseDescriptionText("Full Course Description\nWelcome to JavaScript."),
    "Welcome to JavaScript.",
  );
  assert.equal(
    courseDescriptionText("  Course overview:\n\nLearn the basics."),
    "Learn the basics.",
  );
  assert.equal(
    courseDescriptionText("About this course\nRecite with confidence."),
    "Recite with confidence.",
  );
  assert.equal(
    courseDescriptionText(
      "Introduction to Tajweed covers the rules of recitation.",
    ),
    "Introduction to Tajweed covers the rules of recitation.",
    "a real sentence is not a heading",
  );
  assert.equal(
    courseDescriptionText("Description"),
    "Description",
    "a heading with nothing after it is kept",
  );
  assert.equal(
    courseDescriptionText("Welcome!\nCourse description"),
    "Welcome!\nCourse description",
    "only the first line is checked",
  );
  assert.equal(
    descriptionStartsWithHeading("Full Course Description\nWelcome."),
    true,
  );
  assert.equal(descriptionStartsWithHeading("Welcome to the course."), false);
});

test("an outcome ending with a colon is an introduction, not an outcome", () => {
  assert.deepEqual(
    splitOutcomes([
      "By the end of this course, learners will be able to:",
      "Explain JavaScript",
      " ",
      "Use loops",
    ]),
    {
      lead: ["By the end of this course, learners will be able to:"],
      items: ["Explain JavaScript", "Use loops"],
    },
  );
  assert.deepEqual(splitOutcomes([]), { lead: [], items: [] });
  assert.deepEqual(outcomeLeadIns("You will be able to:\nRecite Al-Fatiha\n"), [
    "You will be able to:",
  ]);
});
