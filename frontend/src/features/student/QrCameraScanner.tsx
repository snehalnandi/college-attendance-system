import { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, ImageUp, ShieldAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'

interface QrCameraScannerProps {
  disabled: boolean
  onScan: (decodedText: string) => Promise<void>
  allowImageUpload?: boolean
  idleHint?: string
}

export function QrCameraScanner({
  disabled,
  onScan,
  allowImageUpload = false,
  idleHint = 'Tap Start Camera and point at the classroom projector QR.',
}: QrCameraScannerProps) {
  const rawId = useId().replace(/:/g, '')
  const elementId = `qr-reader-${rawId}`

  const scannerRef = useRef<Html5Qrcode | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const processingRef = useRef(false)
  const [running, setRunning] = useState(false)
  const [scanningFile, setScanningFile] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)

  const stopCamera = async () => {
    const instance = scannerRef.current
    if (!instance) return
    try {
      if (instance.isScanning) {
        await instance.stop()
      }
      instance.clear()
    } catch {
      // Ignore cleanup errors if stream already closed
    } finally {
      scannerRef.current = null
      setRunning(false)
    }
  }

  const startCamera = async () => {
    setCameraError(null)
    if (!window.isSecureContext) {
      setCameraError(
        'Camera scanning requires HTTPS (or localhost). Use the fallback method or upload a QR image.',
      )
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser does not support camera access here.')
      return
    }

    try {
      const instance = new Html5Qrcode(elementId)
      scannerRef.current = instance

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (processingRef.current || disabled) return
          processingRef.current = true
          void stopCamera()
          void onScan(decodedText).finally(() => {
            processingRef.current = false
          })
        },
        () => {
          // Ignore per-frame "no QR detected" noise
        },
      )
      setRunning(true)
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}.`
          : 'Unable to open camera on this device.',
      )
      await stopCamera()
    }
  }

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || disabled) return
    setCameraError(null)
    setScanningFile(true)
    await stopCamera()

    const instance = new Html5Qrcode(elementId)
    try {
      const decodedText = await instance.scanFile(file, false)
      await onScan(decodedText)
    } catch (err) {
      setCameraError(
        err instanceof Error && err.message
          ? `Could not read a valid QR from image (${err.message}). Capture a clear QR image and retry.`
          : 'No valid QR code found in the uploaded image.',
      )
    } finally {
      try {
        instance.clear()
      } catch {
        // Ignore cleanup when showImage is false
      }
      setScanningFile(false)
      e.target.value = ''
    }
  }

  useEffect(() => {
    return () => {
      void stopCamera()
    }
  }, [])

  return (
    <div className="space-y-4">
      <div
        className="overflow-hidden rounded-2xl border p-3"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div
          id={elementId}
          className="mx-auto min-h-[240px] w-full max-w-[340px] overflow-hidden rounded-xl bg-black/90 flex items-center justify-center"
        >
          {!running && (
            <div className="p-6 text-center text-xs text-gray-300">
              <Camera className="mx-auto mb-2 h-6 w-6 opacity-75" />
              {idleHint}
            </div>
          )}
        </div>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border p-3 text-xs"
          style={{
            backgroundColor: 'var(--status-warn-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--status-warn-ink)',
          }}
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {!running ? (
          <button
            type="button"
            disabled={disabled || scanningFile}
            onClick={() => void startCamera()}
            className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <Camera className="h-4 w-4" />
            <span>Start Camera Scanner</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <CameraOff className="h-4 w-4" />
            <span>Stop Camera</span>
          </button>
        )}

        {allowImageUpload && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImageUpload(e)}
            />
            <button
              type="button"
              disabled={disabled || scanningFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <ImageUp className="h-4 w-4" />
              <span>{scanningFile ? 'Reading QR...' : 'Upload QR Image'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
