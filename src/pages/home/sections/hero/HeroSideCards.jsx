import { CheckCircle2, NotebookPen, PlayCircle } from "lucide-react";
import "./hero-side-cards.css";

// Example cards that fill the empty space beside the centred hero on wide screens.
// They illustrate what learning on DarsLearn looks like (tajweed, notes, progress,
// quizzes). The values are examples, not the visitor's data, so the layer is hidden
// from assistive technology and never takes clicks. The hero content is unchanged.
export default function HeroSideCards() {
  return (
    <div className="hero-side" aria-hidden="true">
      <div className="hero-side-col hero-side-col--left">
        <div className="hero-side-card hero-side-tajweed">
          <p className="hero-side-label">Tajweed ka rule</p>
          {/* Teacher-reviewed text only. The highlighted part carries the rule. */}
          <p className="hero-side-arabic" lang="ar" dir="rtl">
            إِ<span>نَّ</span>
          </p>
          <p className="hero-side-title">Ghunnah</p>
          <p className="hero-side-text">
            Shadda wale ن ya م par awaaz naak se nikaalein, 2 counts tak.
          </p>
        </div>
        <div className="hero-side-card hero-side-note">
          <p className="hero-side-row">
            <NotebookPen size={15} />
            <span>My note · Lesson 4</span>
          </p>
          <p className="hero-side-quote">
            Ghunnah ko 2 counts tak rokna hai, phir aage badhna hai.
          </p>
        </div>
      </div>

      <div className="hero-side-col hero-side-col--right">
        <div className="hero-side-card hero-side-progress">
          <p className="hero-side-label">Continue learning</p>
          <p className="hero-side-row hero-side-strong">
            <PlayCircle size={16} />
            <span>Lesson 5 · 6 min</span>
          </p>
          <div className="hero-side-bar">
            <span style={{ width: "45%" }} />
          </div>
          <p className="hero-side-text">45% complete · saved on every device</p>
        </div>
        <div className="hero-side-card hero-side-quiz">
          <p className="hero-side-row">
            <CheckCircle2 size={16} />
            <span>Section quiz passed</span>
          </p>
          <p className="hero-side-score">
            4<span> / 5 correct</span>
          </p>
        </div>
      </div>
    </div>
  );
}
