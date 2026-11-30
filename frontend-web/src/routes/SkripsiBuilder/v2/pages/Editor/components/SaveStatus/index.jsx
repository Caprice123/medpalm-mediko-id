import { FaCheck, FaSpinner, FaExclamationTriangle } from 'react-icons/fa'
import { Status, Spinner } from './SaveStatus.styles'

// Whether the document is safe, in the one spot that always answers it.
//
// This replaced a "Simpan" button. Autosave already closes every way out of
// the editor — the idle flush, the 30s sweep, and the leave guard, which saves
// before it lets anyone navigate — so the button was only ever a button in the
// one case autosave cannot handle by itself: a save that failed, where the
// next attempt is 30 seconds away. That case is the third state below, and it
// is the only one that can be clicked.
//
// "Tersimpan" is not here to be read every day. It is the resting state of the
// failure indicator: a warning that appears in a spot which is otherwise blank
// has no baseline for the student to recognise it against, so the spot earns
// its meaning by normally saying something reassuring.
//
// The brief dirty window after each keystroke is deliberately not a state of
// its own. It resolves itself in two seconds, and a label that flickered on
// every pause would move the toolbar around while the student types.
const SaveStatus = ({ isSaving, hasFailed, onRetry }) => {
  if (hasFailed) {
    return (
      <Status type="button" $failed onClick={onRetry} title="Coba simpan lagi sekarang">
        <FaExclamationTriangle /> Gagal menyimpan
      </Status>
    )
  }

  if (isSaving) {
    return (
      <Status as="span">
        <Spinner><FaSpinner /></Spinner> Menyimpan...
      </Status>
    )
  }

  return (
    <Status as="span" title="Perubahan disimpan otomatis">
      <FaCheck /> Tersimpan
    </Status>
  )
}

export default SaveStatus
