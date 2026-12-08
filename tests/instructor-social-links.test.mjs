import test from "node:test";
import assert from "node:assert/strict";
import {
  SOCIAL_PLATFORM_KEYS,
  normalizeSocialLink,
  normalizeSocialLinks,
} from "../src/features/profile/social-links.js";
import {
  safeSocialLinks,
  websiteName,
} from "../src/features/profile/public-social-links.js";
import { adaptRecordedCourse } from "../src/features/recorded-courses/model/recordedCourseAdapter.js";

test("the editor accepts handles and links and shows what will be saved", () => {
  assert.deepEqual(normalizeSocialLink("youtube", "@darslearn"), {
    url: "https://www.youtube.com/@darslearn",
    error: null,
  });
  assert.deepEqual(
    normalizeSocialLink(
      "instagram",
      "https://instagram.com/dars.learn/?igsh=abc",
    ),
    { url: "https://www.instagram.com/dars.learn", error: null },
  );
  assert.deepEqual(normalizeSocialLink("x", "https://twitter.com/darslearn"), {
    url: "https://x.com/darslearn",
    error: null,
  });
  assert.deepEqual(
    normalizeSocialLink("website", "darslearn.com/about?utm_source=x"),
    { url: "https://darslearn.com/about", error: null },
  );
  assert.deepEqual(
    normalizeSocialLink("github", "  "),
    { url: null, error: null },
    "an empty field removes the link",
  );
  for (const [platform, input] of [
    ["website", "javascript:alert(1)"],
    ["website", "https://192.168.1.1"],
    ["youtube", "https://youtube.com.evil.example/@x"],
    ["whatsapp", "https://wa.me/919999999999"],
    ["facebook", "https://www.facebook.com/sharer.php?u=x"],
    ["instagram", "https://www.instagram.com/p/abc"],
  ])
    assert.ok(
      normalizeSocialLink(platform, input).error,
      `${platform} ${input} is refused`,
    );
  const { links, errors } = normalizeSocialLinks({
    youtube: "@darslearn",
    website: "ftp://x.example",
  });
  assert.deepEqual(links, { youtube: "https://www.youtube.com/@darslearn" });
  assert.deepEqual(
    errors.map((item) => item.field),
    ["links.website"],
  );
  assert.equal(SOCIAL_PLATFORM_KEYS.length, 10);
});

test("public pages render only links the rules would save, once per platform, in platform order", () => {
  const links = safeSocialLinks([
    { platform: "x", url: "https://x.com/darslearn" },
    { platform: "website", url: "https://darslearn.com" },
    { platform: "website", url: "https://second.example" },
    { platform: "instagram", url: "javascript:alert(1)" },
    {
      platform: "youtube",
      url: "https://www.youtube.com/@darslearn?si=tracking",
    },
    { platform: "unknown", url: "https://example.com" },
    null,
    "text",
  ]);
  assert.deepEqual(
    links.map((item) => [item.platform, item.url]),
    [
      ["website", "https://darslearn.com"],
      ["x", "https://x.com/darslearn"],
    ],
  );
  assert.equal(links[1].label, "X (Twitter)");
  assert.deepEqual(safeSocialLinks(undefined), []);
  assert.equal(
    websiteName("https://www.teacher.example/about"),
    "teacher.example",
  );
});

test("course pages keep the instructor's checked social links", () => {
  const course = adaptRecordedCourse({
    _id: "c1",
    title: "Course",
    instructor: {
      id: "a".repeat(24),
      name: "Amina",
      socialLinks: [
        { platform: "github", url: "https://github.com/amina" },
        { platform: "website", url: "data:text/html,x" },
      ],
    },
  });
  assert.deepEqual(course.instructor.socialLinks, [
    { platform: "github", url: "https://github.com/amina", label: "GitHub" },
  ]);
});
