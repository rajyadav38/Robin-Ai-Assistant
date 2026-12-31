import { useState, useRef } from "react";

import {
  Brain,
  X,
  Save,
  Trash2,
  LoaderCircle,
  CheckCircle,
  CircleAlert,
} from "lucide-react";

import "./MemoryPanel.css";

const emptyMemory = {
  preferred_name: "",
  profession: "",
  programming_language: "",
  response_language: "",
  interests: "",
  response_style: "",
  additional_info: "",
};

export default function MemoryPanel({ request, disabled }) {
  const dialogRef = useRef(null);

  const [memory, setMemory] = useState(emptyMemory);

  const [loading, setLoading] = useState(false);

  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [loaded, setLoaded] = useState(false);

  // =========================================
  // OPEN MEMORY PANEL
  // =========================================

  async function openMemory() {
    setError("");

    setSuccess("");

    setLoading(true);

    setLoaded(false);

    setMemory(emptyMemory);

    if (!dialogRef.current.open) {
      dialogRef.current.showModal();
    }

    try {
      const data = await request("/memory");

      setMemory({
        ...emptyMemory,
        ...data.memory,
      });

      setLoaded(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // =========================================
  // CLOSE MEMORY PANEL
  // =========================================

  function closeMemory() {
    if (saving || deleting) return;

    dialogRef.current.close();
  }

  // =========================================
  // UPDATE INPUTS
  // =========================================

  function handleChange(event) {
    const { name, value } = event.target;

    setMemory((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSuccess("");

    setError("");
  }

  // =========================================
  // SAVE MEMORY
  // =========================================

  async function saveMemory(event) {
    event.preventDefault();

    if (!loaded || saving || deleting) return;

    setSaving(true);

    setError("");

    setSuccess("");

    try {
      const data = await request("/memory", "POST", memory);

      setMemory(data.memory);

      setSuccess("Memory saved. Robin will use these preferences.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // =========================================
  // DELETE MEMORY
  // =========================================

  async function clearMemory() {
    if (!loaded || saving || deleting) return;

    const confirmed = window.confirm(
      "Delete all saved preferences? Your chat history will remain.",
    );

    if (!confirmed) return;

    setDeleting(true);

    setError("");

    setSuccess("");

    try {
      await request("/memory", "DELETE");

      setMemory(emptyMemory);

      setSuccess("All saved preferences have been deleted.");
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const processing = saving || deleting;

  return (
    <>
      {/* Sidebar Button */}

      <button
        type="button"
        className="memory-open-btn"
        onClick={openMemory}
        disabled={disabled || loading}
      >
        <Brain size={19} />
        Manage memory
      </button>

      {/* Memory Dialog */}

      <dialog
        ref={dialogRef}
        className="memory-dialog"
        aria-labelledby="memory-title"
        onCancel={(event) => {
          if (processing) {
            event.preventDefault();
          }
        }}
      >
        {/* Header */}

        <div className="memory-header">
          <div className="memory-heading">
            <div className="memory-icon">
              <Brain size={25} />
            </div>

            <div>
              <h2 id="memory-title">Robin Memory</h2>

              <p>Personalize your assistant</p>
            </div>
          </div>

          <button
            type="button"
            className="memory-close"
            onClick={closeMemory}
            disabled={processing}
            aria-label="Close memory settings"
          >
            <X size={21} />
          </button>
        </div>

        {/* Loading */}

        {loading ? (
          <div className="memory-loading">
            <LoaderCircle size={25} className="spinner" />
            Loading your memory...
          </div>
        ) : (
          <form onSubmit={saveMemory}>
            <div className="memory-body">
              <div className="memory-description">
                Robin uses these preferences across your conversations. Saved
                preferences are sent to Gemini with AI requests. Avoid entering
                passwords or sensitive information.
              </div>

              {/* Preferred Name */}

              <label className="memory-field">
                <span>What should Robin call you?</span>

                <input
                  type="text"
                  name="preferred_name"
                  value={memory.preferred_name}
                  onChange={handleChange}
                  placeholder="Raj"
                  maxLength={100}
                  disabled={processing || !loaded}
                />
              </label>

              {/* Profession */}

              <label className="memory-field">
                <span>What do you do?</span>

                <input
                  type="text"
                  name="profession"
                  value={memory.profession}
                  onChange={handleChange}
                  placeholder="B.Tech CSE AI/ML Student"
                  maxLength={150}
                  disabled={processing || !loaded}
                />
              </label>

              {/* Programming Language */}

              <label className="memory-field">
                <span>Preferred programming language</span>

                <input
                  type="text"
                  name="programming_language"
                  value={memory.programming_language}
                  onChange={handleChange}
                  placeholder="Java, Python, JavaScript"
                  maxLength={100}
                  disabled={processing || !loaded}
                />
              </label>

              {/* Response Language */}

              <label className="memory-field">
                <span>Preferred response language</span>

                <select
                  name="response_language"
                  value={memory.response_language}
                  onChange={handleChange}
                  disabled={processing || !loaded}
                >
                  <option value="">Automatic</option>

                  <option value="English">English</option>

                  <option value="Hindi">Hindi</option>

                  <option value="Hinglish">Hinglish</option>
                </select>
              </label>

              {/* Response Style */}

              <label className="memory-field">
                <span>How should Robin respond?</span>

                <select
                  name="response_style"
                  value={memory.response_style}
                  onChange={handleChange}
                  disabled={processing || !loaded}
                >
                  <option value="">Default</option>

                  <option value="Short and concise">Short and concise</option>

                  <option value="Detailed explanations">
                    Detailed explanations
                  </option>

                  <option value="Beginner friendly">Beginner friendly</option>

                  <option value="Professional">Professional</option>

                  <option value="Exam oriented">Exam oriented</option>
                </select>
              </label>

              {/* Interests */}

              <label className="memory-field">
                <span>Interests and hobbies</span>

                <textarea
                  name="interests"
                  value={memory.interests}
                  onChange={handleChange}
                  placeholder="AI, Machine Learning, Web Development, Movies..."
                  rows={3}
                  maxLength={500}
                  disabled={processing || !loaded}
                />
              </label>

              {/* Additional Information */}

              <label className="memory-field">
                <span>Anything else Robin should remember?</span>

                <textarea
                  name="additional_info"
                  value={memory.additional_info}
                  onChange={handleChange}
                  placeholder="I use Java for DSA and Python for AI projects..."
                  rows={4}
                  maxLength={1000}
                  disabled={processing || !loaded}
                />

                <small>{memory.additional_info.length}/1000</small>
              </label>

              {/* Success Message */}

              {success && (
                <div className="memory-success" role="status">
                  <CheckCircle size={18} />

                  {success}
                </div>
              )}

              {/* Error Message */}

              {error && (
                <div className="memory-error" role="alert">
                  <CircleAlert size={18} />

                  {error}
                </div>
              )}

              {!loaded && (
                <button
                  type="button"
                  className="memory-save"
                  onClick={openMemory}
                >
                  Retry loading
                </button>
              )}
            </div>

            {/* Footer Buttons */}

            <div className="memory-footer">
              <button
                type="button"
                className="memory-delete"
                onClick={clearMemory}
                disabled={processing || !loaded}
              >
                {deleting ? (
                  <LoaderCircle size={17} className="spinner" />
                ) : (
                  <Trash2 size={17} />
                )}

                {deleting ? "Clearing..." : "Clear memory"}
              </button>

              <button
                type="submit"
                className="memory-save"
                disabled={processing || !loaded}
              >
                {saving ? (
                  <LoaderCircle size={17} className="spinner" />
                ) : (
                  <Save size={17} />
                )}

                {saving ? "Saving..." : "Save memory"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
