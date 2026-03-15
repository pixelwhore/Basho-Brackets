type SaveDialogProps = {
  directoryPath: string;
  fileName: string;
  isOpen: boolean;
  onBrowseDirectory: () => void;
  onCancel: () => void;
  onChangeFileName: (value: string) => void;
  onConfirm: () => void;
};

export function SaveDialog({
  directoryPath,
  fileName,
  isOpen,
  onBrowseDirectory,
  onCancel,
  onChangeFileName,
  onConfirm
}: SaveDialogProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="save-dialog-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Save Tournament</p>
            <h2 id="save-dialog-title">Choose a folder and file name</h2>
          </div>
        </div>

        <label>
          Save folder
          <div className="path-row">
            <input value={directoryPath} readOnly placeholder="Choose a folder" />
            <button type="button" className="button button-secondary" onClick={onBrowseDirectory}>
              Browse
            </button>
          </div>
        </label>

        <label>
          File name
          <input
            value={fileName}
            onChange={(event) => onChangeFileName(event.target.value)}
            placeholder="spring-regional-basho"
          />
        </label>

        <p className="supporting-text">Files are saved as JSON so they can be reopened later.</p>

        <div className="inline-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="button" onClick={onConfirm} disabled={!fileName.trim()}>
            Save Tournament
          </button>
        </div>
      </div>
    </div>
  );
}
