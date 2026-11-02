import React, { useState } from 'react';

const HINT_EXAMPLES = ['Andrew Ng', 'Geoffrey Hinton', 'Yann LeCun', 'Fei-Fei Li'];

export default function HeroSearch({ onSearch, isLoading }) {
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    onSearch(query.trim());
  };

  const handleHintClick = (hint) => {
    setQuery(hint);
    onSearch(hint);
  };

  return (
    <section className="hero-section" id="heroSection">
      <div className="simple-brand">
        <i className="fa-solid fa-graduation-cap simple-brand-icon"></i>
        <h1 className="simple-title">Google Scholar Explorer</h1>
      </div>

      <div className="search-container">
        <form onSubmit={handleSubmit} className="search-form">
          <div className="search-input-wrapper">
            <i className="fa-solid fa-magnifying-glass search-icon"></i>
            <input
              type="text"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search researcher name or paste Scholar profile URL..."
              autoComplete="off"
              required
            />
            {query && (
              <button
                type="button"
                className="clear-btn"
                style={{ display: 'block' }}
                onClick={() => setQuery('')}
                title="Clear search"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            )}
          </div>

          <button
            type="submit"
            className={`btn btn-primary search-submit-btn ${isLoading ? 'loading' : ''}`}
            disabled={isLoading}
          >
            <span className="btn-text-inner">
              <i className="fa-solid fa-arrow-right"></i> Search
            </span>
            <span className="btn-spinner">
              <i className="fa-solid fa-circle-notch fa-spin"></i>
            </span>
          </button>
        </form>

        <div className="search-hints">
          <span className="hints-label">Try:</span>
          {HINT_EXAMPLES.map((hint) => (
            <span
              key={hint}
              className="hint-pill"
              onClick={() => handleHintClick(hint)}
            >
              {hint}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

