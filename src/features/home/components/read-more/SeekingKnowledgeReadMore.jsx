const SeekingKnowledgeReadMore = ({ readMoreToggle, setReadMoreToggle }) => {
  return (
    <>
      <div>
        <div onClick={() => setReadMoreToggle(!readMoreToggle)}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            height="24"
            viewBox="0 -960 960 960"
            width="24"
          >
            <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z" />
          </svg>
        </div>
        <div>
          <h1>The Obligation of Seeking Knowledge in Islam</h1>
          <p>
            In Islam, the pursuit of knowledge stands as a fundamental duty and
            an honored endeavor for every Muslim. The Prophet Muhammad (peace be
            upon him) unequivocally stated,{" "}
            <strong>
              &quot;Seeking knowledge is a duty upon every Muslim.&quot;
            </strong>{" "}
            This Hadith underscores the obligatory nature of acquiring
            knowledge, encompassing both religious understanding and worldly
            education.
          </p>
          <p>
            The Quran echoes this sentiment, urging believers to seek
            enlightenment through learning. In Surah Taha, verse 114, it is
            mentioned,{" "}
            <strong>
              &quot;And say: My Lord, increase me in knowledge.&quot;
            </strong>{" "}
            This divine encouragement emphasizes the significance of seeking
            knowledge and beseeching God for its augmentation.
          </p>
          <p>
            Throughout Islamic history, the pursuit of knowledge has been
            revered and cultivated. Scholars and luminaries of Islam established
            centers of learning that transcended religious studies, encompassing
            a broad spectrum of disciplines. These institutions fostered an
            environment conducive to intellectual exploration, advancing
            knowledge in fields such as mathematics, astronomy, medicine,
            philosophy, and beyond.
          </p>
          <p>
            Our website stands as a testament to this noble duty of seeking
            knowledge in Islam. We are committed to providing a comprehensive
            platform for Islamic education, catering to the diverse dimensions
            of learning in accordance with the teachings of Islam. Our goal is
            to facilitate an enriching journey for individuals to fulfill the
            sacred obligation of seeking knowledge, empowering personal growth,
            and contributing positively to society.
          </p>
          <p>
            Join us on this educational expedition as we embrace the duty of
            seeking knowledge, honoring the legacy of scholarship within Islam,
            and nurturing a community dedicated to intellectual enlightenment
            and spiritual enrichment.
          </p>
        </div>
      </div>
    </>
  );
};

export default SeekingKnowledgeReadMore;
