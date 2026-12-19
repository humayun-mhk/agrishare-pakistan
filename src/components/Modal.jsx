import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
export default function Modal({ open, onClose, title, children }) {
  const panel = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.querySelector('button, input, select, textarea, a, [tabindex]:not([tabindex="-1"])')?.focus()
    function handleKeyDown(event) {
      if (event.key === 'Escape') onCloseRef.current()
      if (event.key !== 'Tab' || !panel.current) return
      const elements = [...panel.current.querySelectorAll('button, input, select, textarea, a, [tabindex]:not([tabindex="-1"])')].filter((item) => !item.disabled)
      if (!elements.length) { event.preventDefault(); panel.current.focus(); return }
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.()
    }
  }, [open])
  if (!open) return null
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section ref={panel} tabIndex="-1" className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><h2 id="modal-title">{title}</h2><button type="button" onClick={onClose} aria-label="Close"><X/></button></div>{children}</section></div>
}
