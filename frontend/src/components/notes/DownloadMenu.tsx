import type { ReactElement, RefObject } from 'react';
import { notesApi } from '../../api/notes.api';
import { errorMessage } from '../../context/noteMoves';
import { useToast } from '../../hooks/useToast';
import type { ExportFormat, Note } from '../../types/models';
import { saveFile } from '../../utils/download';
import { Popover } from '../common/Popover';
import { MenuItems } from './NoteMenu';

type Props = {
  note: Note;
  /** The button it opens from. */
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
};

const FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'txt', label: 'Plain text (.txt)' },
  { format: 'md', label: 'Markdown (.md)' },
  { format: 'json', label: 'Inkwell file (.json)' },
];

/** Downloads the note, as last saved, in the chosen format. */
export function DownloadMenu({ note, anchorRef, onClose }: Props): ReactElement {
  const toast = useToast();

  const download = async (format: ExportFormat): Promise<void> => {
    try {
      saveFile(await notesApi.exportNote(note.id, format));
    } catch (err) {
      toast.error(`Could not download the note. ${errorMessage(err)}`);
    }
  };

  return (
    <Popover open anchorRef={anchorRef} onClose={onClose} role="menu" label="Download as">
      <MenuItems
        items={FORMATS.map(({ format, label }) => ({
          label,
          icon: 'download',
          onSelect: () => void download(format),
        }))}
        onChoose={() => {
          onClose();
          anchorRef.current?.focus();
        }}
      />
    </Popover>
  );
}
