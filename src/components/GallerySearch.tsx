import { type KeyboardEvent, useRef } from "react";
import { flushSync } from "react-dom";
import { Search, X } from "lucide-react";

interface GallerySearchProps {
  open: boolean;
  query: string;
  // The open tab, such as "All weeks", for the field's accessible name.
  scope: string;
  onOpen: () => void;
  onClose: () => void;
  onChange: (query: string) => void;
}

/** A search icon that opens into a search field in the same spot. */
export function GallerySearch({ open, query, scope, onOpen, onClose, onChange }: GallerySearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Render first, then focus inside the tap, or iOS won't bring up the keyboard.
  function openField() {
    flushSync(onOpen);
    inputRef.current?.focus();
  }

  // With text in the field this clears it. With an empty field it closes the search.
  function clearOrClose() {
    if (query.length > 0) {
      onChange("");
      inputRef.current?.focus();
    } else {
      flushSync(onClose);
      toggleRef.current?.focus();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    clearOrClose();
  }

  if (!open) {
    return (
      <button
        ref={toggleRef}
        type="button"
        className="auth-button gallery-search-toggle"
        aria-label="Search submissions"
        title="Search submissions"
        onClick={openField}
      >
        <Search size={18} aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      role="search"
      className="gallery-search"
      onSubmit={(event) => {
        event.preventDefault();
        // Results are already showing, so Enter only puts the phone keyboard away.
        inputRef.current?.blur();
      }}
    >
      <Search className="gallery-search-icon" size={18} aria-hidden="true" />
      <input
        ref={inputRef}
        className="gallery-search-input"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={120}
        aria-label={`Search ${scope} by app, person, partner or description`}
        placeholder="App, person or partner"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        className="gallery-search-close"
        aria-label={query.length > 0 ? "Clear search" : "Close search"}
        onClick={clearOrClose}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </form>
  );
}
