import { WorkspacePage } from "@/components/lms/WorkspaceUI.jsx";
import QuestionInbox from "@/features/questions/QuestionInbox.jsx";

export const LearnerQuestions = () => (
  <WorkspacePage
    eyebrow="Your learning"
    title="Questions"
    description="Your private conversations with your instructors."
  >
    <QuestionInbox role="learner" />
  </WorkspacePage>
);

export const InstructorQuestions = () => (
  <WorkspacePage
    eyebrow="Teaching"
    title="Questions"
    description="Private questions from the learners of your courses. The longest waiting is first."
  >
    <QuestionInbox role="instructor" />
  </WorkspacePage>
);

export const AdminQuestions = () => (
  <WorkspacePage
    eyebrow="Administration"
    title="Questions"
    description="Private conversations between learners and instructors. Open one only when there is a reason, such as a complaint. Each time is recorded."
  >
    <QuestionInbox role="admin" />
  </WorkspacePage>
);
