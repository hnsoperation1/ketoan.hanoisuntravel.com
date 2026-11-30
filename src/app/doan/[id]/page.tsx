'use client'

import { useEffect, useState, useCallback, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Loader2,
  Copy,
  Check,
  X,
  Pencil,
  FileText,
  Upload,
  UserPlus,
  ImagePlus,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Eye,
  Trash2,
  Plus,
  Search,
  Download,
} from 'lucide-react'
import { GitMerge } from 'lucide-react'
import { tinhGrossTuNet } from '@/lib/tax'
import FilterPicker from '@/components/FilterPicker'
import { SelectMenu } from '@/components/SelectMenu'
import { useConfirmDialog } from '@/components/ConfirmDialog'
import { ModalOverlay } from '@/components/ModalOverlay'
import { SlideOverClose } from '@/components/SlideOverClose'
import { SaBadge } from '@/components/SaBadge'
import { useMenuDanAnh } from '@/components/MenuDanAnh'
import type { Doan, HoSoWithNhanSu, TrangThaiHoSo, HoSoHopDongFile, AiExtractedFields, ImageKind, HopDongTemplate, LoaiNhanSu } from '@/types'
import { TRANG_THAI_LABELS } from '@/types'
import { buildDsHdvRows } from '@/lib/export-format'
import { buildContractFileName } from '@/lib/contract-file-name'
import { formatDateVN, deriveTinhTp } from '@/lib/format'
import { useTopbar } from '@/contexts/topbar'
import { useAuth } from '@/contexts/auth'
import DateInput from '@/components/DateInput'
import NganHangInput from '@/components/NganHangInput'
import { useResizableColumns } from '@/hooks/useResizableColumns'
import { compressImage, MAX_UPLOAD_BYTES } from '@/lib/compressImage'
import { canScreen } from '@/lib/screens'
import QuyetToanTab from './quyet-toan/QuyetToanTab'
import { GopDoanModal } from './GopDoanModal'

const HO_SO_COLS = [
  { key: 'expand', label: '', width: 40 },
  { key: 'nhan_su', label: 'Nhân sự', width: 200 },
  { key: 'lien_he', label: 'Liên hệ', width: 160 },
  { key: 'the_hdv', label: 'Thẻ HDV', width: 140 },
  { key: 'ctp_thuc_nhan', label: 'CTP (thực nhận)', align: 'right' as const, width: 140 },
  { key: 'ctp', label: 'CTP', align: 'right' as const, width: 130 },
  { key: 'ngan_hang', label: 'Ngân hàng', width: 180 },
  { key: 'trang_thai', label: 'Trạng thái', width: 140 },
]
const FILES_TAB_COLS = [
  { key: 'nguoi', label: 'Người', width: 220 },
  { key: 'so_hop_dong', label: 'Số hợp đồng', width: 160 },
  { key: 'ngay_ky', label: 'Ngày ký', width: 130 },
  { key: 'action', label: '', width: 80 },
]

const STATUS_COLORS: Record<TrangThaiHoSo, string> = {
  cho_xac_nhan_ai: 'bg-amber-50 text-amber-700',
  da_xac_nhan: 'bg-brand-50 text-brand-700',
  da_thanh_toan: 'bg-emerald-50 text-emerald-700',
  da_xuat_hd: 'bg-violet-50 text-violet-700',
  da_gui_ky_amis: 'bg-violet-50 text-violet-700',
  da_ky_xong: 'bg-emerald-50 text-emerald-700',
}

type Tab = 'info' | 'hdv' | 'files' | 'quyet-toan'

const LOAI_THE_HDV_SELECT = [{ value: '', label: '- Chọn -' }, ...['Nội địa', 'Quốc tế'].map((o) => ({ value: o, label: o }))]

// Các mức CTP/ngày hay dùng, 800k để đầu (vị trí dễ bấm nhất) + tô nổi bật
const CTP_NGAY_CHIPS = [800000, 500000, 700000, 900000, 1000000, 2000000, 3000000, 4000000, 5000000, 10000000]
const SO_NGAY_CHIPS = [1, 2, 3, 4, 5, 6]

function formatChipMoney(v: number) {
  return v >= 1_000_000 ? `${v / 1_000_000} tr` : `${v / 1000}k`
}

/** Input số tiền có dấu chấm hàng nghìn, click vào hiện chips mức hay dùng. */
function MoneyChipInput({
  value,
  onChange,
  onCommit,
  placeholder,
  className,
}: {
  value: string
  onChange: (digits: string) => void
  onCommit?: () => void
  placeholder?: string
  className?: string
}) {
  const [showChips, setShowChips] = useState(false)
  return (
    <div>
      <input
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        value={value ? Number(value).toLocaleString('vi-VN') : ''}
        onFocus={() => setShowChips(true)}
        onBlur={() => {
          setShowChips(false)
          onCommit?.()
        }}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={className ?? inputCls}
      />
      {showChips && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {CTP_NGAY_CHIPS.map((v) => (
            <button
              key={v}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(String(v))
                onCommit?.()
              }}
              className={
                v === 800000
                  ? 'px-2.5 py-1 rounded-full bg-accent-500 text-white text-xs font-bold hover:bg-accent-600 transition-colors'
                  : 'px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 text-xs font-medium hover:bg-gray-200 transition-colors'
              }
            >
              {formatChipMoney(v)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Input số ngày, click vào hiện chips 1-6. */
function DayChipInput({
  value,
  onChange,
  onCommit,
  className,
}: {
  value: string
  onChange: (v: string) => void
  onCommit?: () => void
  className?: string
}) {
  const [showChips, setShowChips] = useState(false)
  return (
    <div>
      <input
        type="number"
        value={value}
        onFocus={() => setShowChips(true)}
        onBlur={() => {
          setShowChips(false)
          onCommit?.()
        }}
        onChange={(e) => onChange(e.target.value)}
        className={className ?? inputCls}
      />
      {showChips && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {SO_NGAY_CHIPS.map((v) => (
            <button
              key={v}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(String(v))
                onCommit?.()
              }}
              className="w-7 h-7 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold hover:bg-gray-200 transition-colors"
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Danh mục "Loại nhân sự" — do kế toán tự tạo (vd "HDV", "MC", "Lái xe"...), có
 *  mã ngắn (`ma`) dùng để đặt tên file hợp đồng + khớp biểu mẫu Word, và (2026-09)
 *  có thể gán thẳng 1 `mau_hop_dong_id` — xem ManageLoaiNhanSuModal. Mỗi nơi cần
 *  danh sách này tự gọi hook riêng (đơn giản hơn truyền props xuyên nhiều modal độc lập). */
function useLoaiNhanSuList() {
  const [list, setList] = useState<LoaiNhanSu[]>([])
  // Tải kèm luôn danh sách mẫu hợp đồng active — mọi nơi cần
  // CreateLoaiNhanSuModal/EditLoaiNhanSuModal (chọn mẫu HĐ) đều đã gọi
  // useLoaiNhanSuList() sẵn, dùng lại templates ở đây khỏi phải fetch riêng.
  const [templates, setTemplates] = useState<HopDongTemplate[]>([])

  useEffect(() => {
    async function loadList() {
      const res = await fetch('/api/loai-nhan-su')
      if (!res.ok) return
      const data = await res.json()
      setList((data.loai_nhan_su ?? []) as LoaiNhanSu[])
    }
    async function loadTemplates() {
      const res = await fetch('/api/hop-dong-templates')
      if (!res.ok) return
      const data = await res.json()
      setTemplates(((data.templates ?? []) as HopDongTemplate[]).filter((t) => t.is_active))
    }
    void loadList()
    void loadTemplates()
  }, [])

  async function create(ten: string, ma: string, mauHopDongIds: string[] = []): Promise<LoaiNhanSu | null> {
    const res = await fetch('/api/loai-nhan-su', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ten, ma, mau_hop_dong_ids: mauHopDongIds }),
    })
    if (!res.ok) return null
    const data = await res.json()
    const created = data.loai_nhan_su as LoaiNhanSu
    setList((prev) => [...prev, created].sort((a, b) => a.ten.localeCompare(b.ten)))
    return created
  }

  async function update(id: string, patch: { ten?: string; ma?: string; mau_hop_dong_ids?: string[] }): Promise<LoaiNhanSu | null> {
    const res = await fetch(`/api/loai-nhan-su/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) return null
    const data = await res.json()
    const updated = data.loai_nhan_su as LoaiNhanSu
    setList((prev) => prev.map((l) => (l.id === updated.id ? updated : l)).sort((a, b) => a.ten.localeCompare(b.ten)))
    return updated
  }

  return { list, templates, create, update }
}

/** Danh sách tick chọn mẫu hợp đồng — dùng chung ở form tạo/sửa loại nhân sự.
 *  1 loại nhân sự có thể gán NHIỀU mẫu (vd theo mức lương/mùa) — kế toán tự
 *  chọn đúng mẫu lúc xuất hợp đồng nếu gán từ 2 mẫu trở lên (xem
 *  xuat-hop-dong/route.ts). Không tick cái nào = không gán trực tiếp, vẫn rơi
 *  về cách khớp mã cũ lúc xuất hợp đồng. */
function MauHopDongPicker({ templates, value, onChange }: { templates: HopDongTemplate[]; value: string[]; onChange: (ids: string[]) => void }) {
  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  }

  return (
    <>
      <label className="block text-xs font-semibold text-gray-500 mb-1">Mẫu hợp đồng tương ứng</label>
      <div className="w-full border border-gray-200 rounded-xl px-1 py-1 mb-2 max-h-32 overflow-y-auto">
        {templates.length === 0 && <p className="text-xs text-gray-400 px-2 py-1.5">Chưa có mẫu hợp đồng nào.</p>}
        {templates.map((t) => (
          <label key={t.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 cursor-pointer text-sm">
            <input type="checkbox" checked={value.includes(t.id)} onChange={() => toggle(t.id)} className="accent-brand-500" />
            {t.ten}
          </label>
        ))}
      </div>
    </>
  )
}

/** Modal nhỏ để nhập tên + mã + mẫu hợp đồng cho 1 loại nhân sự mới — mở từ
 *  bên trong ManageLoaiNhanSuModal. */
function CreateLoaiNhanSuModal({
  templates,
  onClose,
  onCreate,
}: {
  templates: HopDongTemplate[]
  onClose: () => void
  onCreate: (ten: string, ma: string, mauHopDongIds: string[]) => Promise<LoaiNhanSu | null>
}) {
  const [ten, setTen] = useState('')
  const [ma, setMa] = useState('')
  const [mauHopDongIds, setMauHopDongIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!ten.trim() || !ma.trim() || saving) return
    setSaving(true)
    setError('')
    const created = await onCreate(ten.trim(), ma.trim(), mauHopDongIds)
    setSaving(false)
    if (!created) {
      setError('Có lỗi xảy ra, thử lại nhé')
      return
    }
    onClose()
  }

  return (
    <ModalOverlay className="z-[70] flex items-center justify-center bg-black/30 px-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Tạo loại nhân sự mới</h3>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Tên loại</label>
          <input
            autoFocus
            value={ten}
            onChange={(e) => setTen(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            placeholder="VD: HDV nội địa, Lái xe..."
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 mb-2 focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300"
          />
          <label className="block text-xs font-semibold text-gray-500 mb-1">Mã ngắn</label>
          <input
            value={ma}
            onChange={(e) => setMa(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            placeholder="VD: LX (dùng đặt tên file + khớp mẫu hợp đồng)"
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 mb-2 focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300"
          />
          <MauHopDongPicker templates={templates} value={mauHopDongIds} onChange={setMauHopDongIds} />
          {error && <p className="text-xs text-red-500 mb-2">{error}</p>}
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !ten.trim() || !ma.trim()}
              className="flex-1 px-3 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </div>
    </ModalOverlay>
  )
}

/** Modal sửa 1 loại nhân sự đã có (tên/mã/mẫu hợp đồng) — mở từ dòng tương
 *  ứng trong ManageLoaiNhanSuModal. */
function EditLoaiNhanSuModal({
  loai,
  templates,
  onClose,
  onSave,
}: {
  loai: LoaiNhanSu
  templates: HopDongTemplate[]
  onClose: () => void
  onSave: (patch: { ten: string; ma: string; mau_hop_dong_ids: string[] }) => Promise<LoaiNhanSu | null>
}) {
  const [ten, setTen] = useState(loai.ten)
  const [ma, setMa] = useState(loai.ma)
  const [mauHopDongIds, setMauHopDongIds] = useState<string[]>(loai.mau_hop_dong_list.map((t) => t.id))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!ten.trim() || !ma.trim() || saving) return
    setSaving(true)
    setError('')
    const updated = await onSave({ ten: ten.trim(), ma: ma.trim(), mau_hop_dong_ids: mauHopDongIds })
    setSaving(false)
    if (!updated) {
      setError('Có lỗi xảy ra, thử lại nhé')
      return
    }
    onClose()
  }

  return (
    <ModalOverlay className="z-[70] flex items-center justify-center bg-black/30 px-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Sửa loại nhân sự</h3>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Tên loại</label>
          <input
            autoFocus
            value={ten}
            onChange={(e) => setTen(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 mb-2 focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300"
          />
          <label className="block text-xs font-semibold text-gray-500 mb-1">Mã ngắn</label>
          <input
            value={ma}
            onChange={(e) => setMa(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 mb-2 focus:outline-none focus:ring-2 focus:ring-brand-100 focus:border-brand-300"
          />
          <MauHopDongPicker templates={templates} value={mauHopDongIds} onChange={setMauHopDongIds} />
          {error && <p className="text-xs text-red-500 mb-2">{error}</p>}
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !ten.trim() || !ma.trim()}
              className="flex-1 px-3 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </div>
    </ModalOverlay>
  )
}

/** Modal quản lý danh mục "Loại nhân sự" — mở từ nút riêng cạnh dropdown lọc
 *  (dropdown lọc GIỮ NGUYÊN, không đụng tới). Liệt kê toàn bộ loại, bấm vào
 *  từng dòng để sửa (kèm gán mẫu hợp đồng), và nút "+ Loại nhân sự" tạo mới
 *  giờ nằm hẳn trong này thay vì ở thanh công cụ ngoài. */
function ManageLoaiNhanSuModal({
  list,
  templates,
  onClose,
  onCreate,
  onUpdate,
}: {
  list: LoaiNhanSu[]
  templates: HopDongTemplate[]
  onClose: () => void
  onCreate: (ten: string, ma: string, mauHopDongIds: string[]) => Promise<LoaiNhanSu | null>
  onUpdate: (id: string, patch: { ten: string; ma: string; mau_hop_dong_ids: string[] }) => Promise<LoaiNhanSu | null>
}) {
  const [editing, setEditing] = useState<LoaiNhanSu | null>(null)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <ModalOverlay className="flex items-center justify-center bg-black/30 px-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-5 max-h-[85vh] flex flex-col">
          <div className="flex items-center justify-between mb-3 shrink-0">
            <h3 className="text-sm font-bold text-gray-900">Danh sách loại nhân sự</h3>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
              <X size={16} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1.5 mb-3">
            {list.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setEditing(l)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-gray-200 hover:border-brand-300 hover:bg-brand-50/40 transition-colors text-left"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{l.ten}</p>
                  <p className="text-xs text-gray-400">
                    Mã: {l.ma}
                    {l.mau_hop_dong_list.length > 0 ? <> · Mẫu HĐ: {l.mau_hop_dong_list.map((t) => t.ten).join(', ')}</> : <span className="text-amber-500"> · Chưa chọn mẫu HĐ</span>}
                  </p>
                </div>
                <Pencil size={14} className="text-gray-300 shrink-0" />
              </button>
            ))}
            {list.length === 0 && <p className="text-xs text-gray-400 text-center py-6">Chưa có loại nhân sự nào.</p>}
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-gray-300 text-xs font-semibold text-gray-500 hover:border-brand-400 hover:text-brand-600 transition-colors"
          >
            <Plus size={13} />
            Loại nhân sự
          </button>
        </div>
      </ModalOverlay>
      {editing && (
        <EditLoaiNhanSuModal
          loai={editing}
          templates={templates}
          onClose={() => setEditing(null)}
          onSave={(patch) => onUpdate(editing.id, patch)}
        />
      )}
      {creating && (
        <CreateLoaiNhanSuModal
          templates={templates}
          onClose={() => setCreating(false)}
          onCreate={onCreate}
        />
      )}
    </>
  )
}

export default function DoanDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { setBreadcrumb, setOnRefresh } = useTopbar()
  const [doan, setDoan] = useState<Doan | null>(null)
  const [hoSo, setHoSo] = useState<HoSoWithNhanSu[]>([])
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState<HoSoWithNhanSu | null>(null)
  const [tab, setTab] = useState<Tab>('info')
  const { user: authUser } = useAuth()
  const coQuyetToan = canScreen(authUser, 'kt-quyet-toan')
  // Làm mới (topbar) khi đang ở tab Quyết toán → tab tự tải lại theo tín hiệu này
  const [qtReload, setQtReload] = useState(0)
  // Mở từ tab Hợp đồng ở Danh sách đoàn (?tab=files) → vào thẳng tab File hợp đồng;
  // từ Bảng tổng hợp quyết toán (?tab=quyet-toan) → tab Quyết toán
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc URL sau khi mount, tránh lệch với HTML server render
    if (t === 'files') setTab('files')
    else if (t === 'quyet-toan') setTab('quyet-toan')
  }, [])
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [addingNhanSu, setAddingNhanSu] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [gopOpen, setGopOpen] = useState(false)
  const [filterLoaiId, setFilterLoaiId] = useState('')
  const [managingLoai, setManagingLoai] = useState(false)
  const loaiNhanSu = useLoaiNhanSuList()
  const filteredHoSo = filterLoaiId ? hoSo.filter((r) => r.nhansu.loai_nhan_su_id === filterLoaiId) : hoSo
  const { widths: hsWidths, startResize: startHsResize } = useResizableColumns('doan-ho-so', Object.fromEntries(HO_SO_COLS.map(c => [c.key, c.width])))
  const hsTotalWidth = HO_SO_COLS.reduce((sum, c) => sum + (hsWidths[c.key] ?? c.width), 0)

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 2000)
  }

  async function handleDeleteDoan() {
    if (!doan || deleting) return
    setDeleting(true)
    const res = await fetch(`/api/doan/${doan.id}`, { method: 'DELETE' })
    setDeleting(false)
    if (res.ok) router.push('/doan')
  }

  const load = useCallback(async () => {
    const res = await fetch(`/api/doan/${params.id}`)
    if (res.ok) {
      const data = await res.json()
      setDoan(data.doan)
      setHoSo(data.ho_so)
    }
    setLoading(false)
  }, [params.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải chi tiết đoàn khi mount, pattern chuẩn cho fetch-on-mount
    void load()
  }, [load])

  useEffect(() => {
    setBreadcrumb(
      <span className="text-sm font-semibold text-gray-700 flex items-center">
        <Link href="/doan" className="text-gray-400 hover:text-brand-600 transition-colors">
          Quyết toán tour
        </Link>
        <span className="text-gray-300 mx-1">/</span> {doan?.ten_doan ?? '...'}
      </span>,
    )
    setOnRefresh(() => {
      void load()
      setQtReload((k) => k + 1)
    })
    return () => {
      setBreadcrumb(null)
      setOnRefresh(null)
    }
  }, [setBreadcrumb, setOnRefresh, doan?.ten_doan, load])

  async function handleCopy() {
    if (!doan) return
    const text = buildDsHdvRows(doan, hoSo)
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="animate-spin text-gray-300" size={28} />
      </div>
    )
  }

  if (!doan) {
    return <div className="p-6 text-center text-gray-400 text-sm">Không tìm thấy đoàn</div>
  }

  return (
    <div className="flex flex-col h-full">
      <div className="h-12 md:h-10 flex items-center gap-3 px-6 border-b border-gray-200 bg-white shrink-0">
        <Link href="/doan" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2 min-w-0">
          <span className="text-gray-400 font-semibold shrink-0">ĐOÀN:</span>
          <span className="truncate">{doan.ten_doan}</span>
          <button
            onClick={() => setTab('info')}
            className="p-1 rounded-lg hover:bg-gray-100 text-gray-300 hover:text-brand-500 transition-colors shrink-0"
            title="Sửa thông tin đoàn"
          >
            <Pencil size={14} />
          </button>
        </h1>
        {!doan.opportunity_id && (
          <button
            onClick={() => setGopOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:border-brand-400 hover:text-brand-600 transition-colors shrink-0"
          >
            <GitMerge size={14} />
            Gộp vào đoàn CRM
          </button>
        )}
        <button
          onClick={() => setDeleteOpen(true)}
          className="p-1.5 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors shrink-0"
          title="Xóa đoàn"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="h-11 md:h-9 flex items-stretch gap-6 px-6 border-b border-gray-200 bg-white">
          <TabButton active={tab === 'info'} onClick={() => setTab('info')}>
            Thông tin đoàn
          </TabButton>
          <TabButton active={tab === 'hdv'} onClick={() => setTab('hdv')}>
            Nhân sự ({hoSo.length})
          </TabButton>
          <TabButton active={tab === 'files'} onClick={() => setTab('files')}>
            File hợp đồng
          </TabButton>
          {coQuyetToan && (
            <TabButton active={tab === 'quyet-toan'} onClick={() => setTab('quyet-toan')}>
              Quyết toán
            </TabButton>
          )}
        </div>

        {tab === 'quyet-toan' && coQuyetToan && (
          <div className="h-[calc(100%-2.75rem)] md:h-[calc(100%-2.25rem)]">
            <QuyetToanTab opportunityId={doan.opportunity_id} reloadSignal={qtReload} />
          </div>
        )}

        <div className={tab === 'quyet-toan' ? 'hidden' : 'p-6'}>
          {tab === 'info' && <DoanInfoTab doan={doan} onSaved={load} />}

          {tab === 'hdv' && (
              <>
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={() => setAddingNhanSu(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-semibold transition-colors"
                  >
                    <UserPlus size={13} />
                    Thêm nhân sự
                  </button>
                  <FilterPicker
                    label="Loại nhân sự"
                    value={filterLoaiId}
                    onChange={setFilterLoaiId}
                    options={loaiNhanSu.list.map((l) => ({ value: l.id, label: l.ten }))}
                    showFilterIcon
                  />
                  <button
                    type="button"
                    onClick={() => setManagingLoai(true)}
                    title="Xem/sửa danh sách loại nhân sự, gán mẫu hợp đồng"
                    className="flex items-center gap-1 px-2.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-500 hover:border-brand-400 hover:text-brand-600 transition-colors"
                  >
                    <Pencil size={13} />
                    DS loại nhân sự
                  </button>
                  <div className="flex-1" />
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    Copy danh sách
                  </button>
                </div>

                <div className="bg-white border border-gray-200 shadow-sm overflow-hidden overflow-x-auto">
                  <table className="tour-accounting-grid text-sm border-collapse fixed-cols-table" style={{ tableLayout: 'fixed', width: hsTotalWidth }}>
                    <thead>
                      <tr className="bg-gray-50">
                        {HO_SO_COLS.map((c) => (
                          <th
                            key={c.key}
                            style={{ width: hsWidths[c.key] ?? c.width }}
                            className={`relative border border-gray-200 px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap overflow-hidden select-none ${
                              c.align === 'right' ? 'text-right' : 'text-left'
                            }`}
                          >
                            {c.label}
                            <div className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-brand-400/50 active:bg-brand-500/60 z-10" onMouseDown={e => startHsResize(c.key, e)} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHoSo.map((r) => (
                        <HoSoRow
                          key={`${r.id}:${r.so_ngay_cong_tac}:${r.chi_tra}`}
                          r={r}
                          onView={() => setViewing(r)}
                          onSaved={(updated) => setHoSo((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))}
                          onDeleted={(deletedId) => {
                            setHoSo((prev) => prev.filter((x) => x.id !== deletedId))
                            showToast('Đã xóa khỏi đoàn')
                          }}
                          onToast={showToast}
                        />
                      ))}
                      {filteredHoSo.length === 0 && (
                        <tr>
                          <td colSpan={8} className="border border-gray-200 px-4 py-14 text-center text-gray-400">
                            {hoSo.length === 0
                              ? 'Chưa có ai trong đoàn này. Gửi ảnh CCCD/thẻ HDV cho Telegram bot để thêm.'
                              : 'Không có ai thuộc loại nhân sự này.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

          {tab === 'files' && <FilesTab doan={doan} hoSo={hoSo} />}
        </div>
      </div>

      {managingLoai && (
        <ManageLoaiNhanSuModal
          list={loaiNhanSu.list}
          templates={loaiNhanSu.templates}
          onClose={() => setManagingLoai(false)}
          onCreate={loaiNhanSu.create}
          onUpdate={loaiNhanSu.update}
        />
      )}

      {viewing && doan && (
        <HoSoDetailModal
          hoSo={viewing}
          doan={doan}
          onClose={() => setViewing(null)}
          onSaved={(updated) => {
            setHoSo((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
            setViewing(updated)
          }}
          onExported={(updated) => {
            setHoSo((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
            setViewing(updated)
          }}
        />
      )}

      {addingNhanSu && doan && (
        <AddNhanSuModal
          doanId={doan.id}
          existingHoSo={hoSo}
          onClose={() => setAddingNhanSu(false)}
          onAdded={(created) => {
            setHoSo((prev) => [...prev, created])
            showToast(`Đã thêm ${created.nhansu.ho_ten}`)
          }}
        />
      )}

      {/* z-[400]: modal giờ gắn vào <body> (ModalOverlay) nên toast phải nổi
          trên mọi lớp modal (kể cả ConfirmDialog z-[300]) — vd "Đã thêm …"
          hiện khi modal Thêm nhân sự vẫn đang mở. */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[400] bg-gray-900 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}

      {gopOpen && (
        <GopDoanModal
          doan={doan}
          soHoSo={hoSo.length}
          onClose={() => setGopOpen(false)}
          onDone={(vaoId) => router.push(`/doan/${vaoId}`)}
        />
      )}

      {deleteOpen && (
          <ModalOverlay className="flex items-center justify-center bg-black/30 px-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-2">Xóa đoàn?</h3>
              <p className="text-xs text-gray-500 mb-4">
                Xóa đoàn <span className="font-semibold text-gray-700">{doan.ten_doan}</span>? Đoàn sẽ ẩn khỏi danh sách,
                hồ sơ/file hợp đồng bên trong vẫn được giữ lại (xóa mềm, có thể khôi phục nếu cần).
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleDeleteDoan}
                  disabled={deleting}
                  className="flex-1 flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold transition-colors"
                >
                  {deleting && <Loader2 size={14} className="animate-spin" />}
                  Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(false)}
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                >
                  Hủy
                </button>
              </div>
            </div>
          </ModalOverlay>
      )}
    </div>
  )
}

/** 1 dòng bảng Nhân sự — CTP/ngày (thực nhận) và Số ngày công tác sửa trực tiếp tại đây
 *  (nhập tay hoặc chọn chip), tự lưu khi rời ô hoặc chọn chip xong. */
function HoSoRow({
  r,
  onView,
  onSaved,
  onDeleted,
  onToast,
}: {
  r: HoSoWithNhanSu
  onView: () => void
  onSaved: (updated: HoSoWithNhanSu) => void
  onDeleted: (id: string) => void
  onToast: (msg: string) => void
}) {
  const n = r.nhansu
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [ctp, setCtp] = useState(() =>
    r.chi_tra != null && r.so_ngay_cong_tac ? String(Math.round(r.chi_tra / r.so_ngay_cong_tac)) : '',
  )
  const [soNgay, setSoNgay] = useState(() => r.so_ngay_cong_tac?.toString() ?? '')

  const soNgayNum = Number(soNgay) || 0
  const ctpNum = Number(ctp) || 0
  const chiTra = ctpNum * soNgayNum
  const soTienChiTra = chiTra > 0 ? tinhGrossTuNet(chiTra) : 0
  const thueNop = soTienChiTra - chiTra
  const donGiaNgay = soNgayNum > 0 ? Math.round(soTienChiTra / soNgayNum) : 0

  async function commit() {
    const update: Record<string, number | null> = {}
    if (soNgay !== (r.so_ngay_cong_tac?.toString() ?? '')) {
      update.so_ngay_cong_tac = soNgayNum > 0 ? soNgayNum : null
    }
    if (soTienChiTra > 0) {
      update.don_gia_ngay = donGiaNgay
      update.so_tien_chi_tra = soTienChiTra
    }
    if (Object.keys(update).length === 0) return
    const res = await fetch(`/api/ho-so/${r.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ho_so: update }),
    })
    if (res.ok) {
      const data = await res.json()
      onSaved(data.ho_so)
      onToast('Đã lưu')
    }
  }

  function closeEdit() {
    commit()
    setEditOpen(false)
  }

  async function handleDelete() {
    if (deleting) return
    setDeleting(true)
    const res = await fetch(`/api/ho-so/${r.id}`, { method: 'DELETE' })
    setDeleting(false)
    if (res.ok) {
      setDeleteOpen(false)
      onDeleted(r.id)
    }
  }

  return (
    <>
    <tr className="hover:bg-gray-50/70 transition-colors align-top">
      <td className="border border-gray-200 px-4 py-3">
        <div className="flex flex-col items-center gap-0.5">
          <button
            type="button"
            title="Xem"
            onClick={onView}
            className="p-1 rounded-lg hover:bg-sky-50 text-gray-300 hover:text-sky-500 transition-colors"
          >
            <Eye size={14} />
          </button>
          <button
            type="button"
            title="Xóa"
            onClick={() => setDeleteOpen(true)}
            className="p-1 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
      <td className="border border-gray-200 px-4 py-3">
        <button
          onClick={onView}
          className="font-semibold text-gray-900 hover:text-brand-600 hover:underline decoration-gray-300 transition-colors text-left block"
        >
          <span className="text-gray-400 font-medium">{n.loai_nhan_su?.ma || 'NS'}:</span> {n.ho_ten}
        </button>
        <div className="text-xs text-gray-900 font-mono mt-1">CCCD: {n.so_cccd ?? '-'}</div>
        <div className="text-xs text-gray-900 mt-1">Ngày sinh: {formatDateVN(n.ngay_sinh) || '-'}</div>
      </td>
      <td className="border border-gray-200 px-4 py-3 text-xs text-gray-900">
        <div>SĐT: {n.sdt ?? '-'}</div>
        <div className="mt-1">Email: {n.email ?? '-'}</div>
        <div className="mt-1">ĐC: {n.dia_chi ?? '-'}</div>
      </td>
      <td className="border border-gray-200 px-4 py-3 text-xs text-gray-900">
        <div>Số thẻ: {n.so_the_hdv ?? '-'}</div>
        <div className="mt-1">Loại thẻ: {n.loai_the_hdv ?? '-'}</div>
        <div className="mt-1">Hạn thẻ: {formatDateVN(n.han_the_hdv) || '-'}</div>
      </td>
      <td className="border border-gray-200 px-4 py-3 min-w-42.5">
        <div className="flex items-start justify-end gap-1">
          <div className="text-xs text-gray-900 font-bold text-right">
            <div>Số ngày: {soNgayNum > 0 ? soNgayNum : '-'}</div>
            <div className="mt-1">CTP/ngày: {ctpNum > 0 ? `${ctpNum.toLocaleString('vi-VN')} VNĐ` : '-'}</div>
            <div className="text-red-600 mt-1">
              Tổng: {soTienChiTra > 0 ? `${chiTra.toLocaleString('vi-VN')} VNĐ` : '-'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="p-1 rounded-lg hover:bg-sky-50 text-gray-300 hover:text-sky-500 transition-colors shrink-0"
          >
            <Pencil size={13} />
          </button>
        </div>
      </td>
      <td className="border border-gray-200 px-4 py-3 text-xs text-gray-900 font-bold text-right">
        <div>TNCN: {soTienChiTra > 0 ? `${thueNop.toLocaleString('vi-VN')} VNĐ` : '-'}</div>
        <div className="mt-1">CTP/ngày: {soTienChiTra > 0 ? `${donGiaNgay.toLocaleString('vi-VN')} VNĐ` : '-'}</div>
        <div className="mt-1">Tổng: {soTienChiTra > 0 ? `${soTienChiTra.toLocaleString('vi-VN')} VNĐ` : '-'}</div>
      </td>
      <td className="border border-gray-200 px-4 py-3 text-xs text-gray-900">
        <div>STK: {n.stk ?? '-'}</div>
        <div className="mt-1">Ngân hàng: {n.ten_ngan_hang ?? '-'}</div>
      </td>
      <td className="border border-gray-200 px-4 py-3">
        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[r.trang_thai]}`}>
          {TRANG_THAI_LABELS[r.trang_thai]}
        </span>
      </td>
    </tr>

    {editOpen && (
          <ModalOverlay className="flex items-center justify-center bg-black/30 px-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-gray-900">
                  <span className="text-gray-400 font-medium">{n.loai_nhan_su?.ma || 'NS'}:</span> {n.ho_ten}
                </h3>
                <button onClick={closeEdit} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400">
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="text-[10px] text-gray-400 mb-1">CTP/ngày</div>
                  <MoneyChipInput value={ctp} onChange={setCtp} onCommit={commit} placeholder="VD: 800.000" />
                </div>
                <div>
                  <div className="text-[10px] text-gray-400 mb-1">Số ngày</div>
                  <DayChipInput value={soNgay} onChange={setSoNgay} onCommit={commit} />
                </div>
                <div className="pt-2 border-t border-gray-100">
                  <div className="text-[10px] text-gray-400 mb-1">Tổng</div>
                  <div className="text-base font-bold text-red-600">
                    {soTienChiTra > 0 ? `${chiTra.toLocaleString('vi-VN')} VNĐ` : '—'}
                  </div>
                </div>
              </div>
            </div>
          </ModalOverlay>
      )}

    {deleteOpen && (
          <ModalOverlay className="flex items-center justify-center bg-black/30 px-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-2">Xóa khỏi đoàn?</h3>
              <p className="text-xs text-gray-500 mb-4">
                Xóa <span className="font-semibold text-gray-700">{n.ho_ten}</span> khỏi đoàn này? Hồ sơ và file hợp đồng đã xuất
                cho người này trong đoàn sẽ mất. Thông tin CCCD/thẻ của người này vẫn được giữ lại (dùng cho đoàn khác).
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold transition-colors"
                >
                  {deleting && <Loader2 size={14} className="animate-spin" />}
                  Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(false)}
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                >
                  Hủy
                </button>
              </div>
            </div>
          </ModalOverlay>
      )}
    </>
  )
}

const IMAGE_KIND_LABELS: Record<ImageKind, string> = {
  cccd_truoc: 'CCCD trước',
  cccd_sau: 'CCCD sau',
  the_hdv: 'Thẻ HDV',
  xac_nhan: 'Xác nhận',
}

const VIEWER_MIN_ZOOM = 0.5
const VIEWER_MAX_ZOOM = 5

/** Khung xem ảnh nhúng (không phải lightbox toàn màn hình) — zoom/xoay/kéo, để
 *  kế toán vừa xem ảnh phóng to vừa đối chiếu với form bên cạnh cùng lúc. Select
 *  ở thanh trên cho sửa lại loại ảnh nếu AI đoán sai. */
function InlineImageViewer({
  url,
  label,
  kind,
  onKindChange,
}: {
  url: string
  label?: string
  kind?: ImageKind | null
  onKindChange?: (kind: ImageKind) => void
}) {
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset zoom/xoay khi đổi ảnh đang xem, không phải state phát sinh từ props
    setZoom(1)
    setRotation(0)
    setPan({ x: 0, y: 0 })
  }, [url])

  function clampZoom(z: number) {
    return Math.min(VIEWER_MAX_ZOOM, Math.max(VIEWER_MIN_ZOOM, z))
  }
  function handleWheel(e: React.WheelEvent) {
    e.preventDefault()
    setZoom((z) => clampZoom(z - e.deltaY * 0.0015))
  }
  function handleMouseDown(e: React.MouseEvent) {
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y }
    setDragging(true)
  }
  function handleMouseMove(e: React.MouseEvent) {
    if (!dragRef.current) return
    setPan({
      x: dragRef.current.panX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.panY + (e.clientY - dragRef.current.startY),
    })
  }
  function endDrag() {
    dragRef.current = null
    setDragging(false)
  }
  function reset() {
    setZoom(1)
    setRotation(0)
    setPan({ x: 0, y: 0 })
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-900 overflow-hidden select-none">
      <div className="flex items-center justify-between px-2 py-1.5 bg-gray-800">
        {onKindChange ? (
          <SelectMenu
            size="sm"
            className="w-32"
            value={kind ?? ''}
            onChange={(v) => onKindChange(v as ImageKind)}
            options={[
              { value: '', label: 'Không rõ' },
              ...(Object.keys(IMAGE_KIND_LABELS) as ImageKind[]).map((k) => ({ value: k, label: IMAGE_KIND_LABELS[k] })),
            ]}
          />
        ) : (
          <span className="text-[11px] text-white/70 truncate px-0.5">{label}</span>
        )}
        <div className="flex items-center gap-0.5">
          <button type="button" title="Thu nhỏ" onClick={() => setZoom((z) => clampZoom(z - 0.25))} className="p-1 rounded text-white/70 hover:text-white hover:bg-white/10">
            <ZoomOut size={13} />
          </button>
          <button type="button" title="Phóng to" onClick={() => setZoom((z) => clampZoom(z + 0.25))} className="p-1 rounded text-white/70 hover:text-white hover:bg-white/10">
            <ZoomIn size={13} />
          </button>
          <button type="button" title="Xoay trái" onClick={() => setRotation((r) => r - 90)} className="p-1 rounded text-white/70 hover:text-white hover:bg-white/10">
            <RotateCcw size={13} />
          </button>
          <button type="button" title="Xoay phải" onClick={() => setRotation((r) => r + 90)} className="p-1 rounded text-white/70 hover:text-white hover:bg-white/10">
            <RotateCw size={13} />
          </button>
        </div>
      </div>
      <div
        className="h-105 overflow-hidden flex items-center justify-center"
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onDoubleClick={reset}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh Supabase Storage (signed URL động) trong khung xem zoom/xoay */}
        <img
          src={url}
          alt=""
          draggable={false}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
            transition: dragging ? 'none' : 'transform 0.1s ease-out',
            maxWidth: '100%',
            maxHeight: '100%',
          }}
        />
      </div>
    </div>
  )
}

function emptyAiFields(): Record<keyof AiExtractedFields, string> {
  return {
    ho_ten: '',
    so_cccd: '',
    ngay_sinh: '',
    ngay_cap: '',
    noi_cap: '',
    dia_chi: '',
    tinh_tp: '',
    so_the_hdv: '',
    loai_the_hdv: '',
    han_the_hdv: '',
    sdt: '',
    ma_so_thue_tncn: '',
    stk: '',
    ten_ngan_hang: '',
    email: '',
  }
}

/** Modal "Thêm nhân sự": dán/thả bộ ảnh của 1 người → AI đọc + tự phân loại ảnh →
 *  kế toán soát/sửa field → Lưu. Lưu xong tự dọn để thêm tiếp người khác luôn,
 *  không phải mở lại modal (paste liên tục cho nhanh, mỗi lần chỉ 1 người để AI
 *  khỏi nhầm ảnh của ai với ai). */
function AddNhanSuModal({
  doanId,
  existingHoSo,
  onClose,
  onAdded,
}: {
  doanId: string
  existingHoSo: HoSoWithNhanSu[]
  onClose: () => void
  onAdded: (created: HoSoWithNhanSu) => void
}) {
  const [phase, setPhase] = useState<'pick' | 'review'>('pick')
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [extracting, setExtracting] = useState(false)
  const [images, setImages] = useState<{ url: string; kind: ImageKind | null }[]>([])
  const [selectedImg, setSelectedImg] = useState(0)
  const [fields, setFields] = useState(emptyAiFields)
  const [loaiNhanSuId, setLoaiNhanSuId] = useState('')
  const [creatingLoai, setCreatingLoai] = useState(false)
  const loaiNhanSu = useLoaiNhanSuList()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const danAnh = useMenuDanAnh(setError)
  const [addedCount, setAddedCount] = useState(0)

  // Mặc định chọn loại "HDV" (giống default cũ của prefix) ngay khi danh mục tải xong,
  // kế toán vẫn đổi tay sang loại khác nếu cần.
  useEffect(() => {
    if (loaiNhanSuId || loaiNhanSu.list.length === 0) return
    const hdv = loaiNhanSu.list.find((l) => l.ma.toUpperCase() === 'HDV')
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tự chọn sẵn loại mặc định khi danh mục tải xong, kế toán vẫn đổi tay được
    setLoaiNhanSuId((hdv ?? loaiNhanSu.list[0]).id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ cần tự chọn 1 lần khi danh mục tải xong lần đầu
  }, [loaiNhanSu.list])

  // Thẻ HDV chỉ có ý nghĩa với loại nhân sự HDV (hướng dẫn viên) — Nhóm múa/MC/NS...
  // không có khái niệm thẻ này, ẩn hẳn 3 field cho gọn thay vì để trống gây hiểu nhầm.
  const isHdv = (loaiNhanSu.list.find((l) => l.id === loaiNhanSuId)?.ma ?? '').toUpperCase() === 'HDV'

  // Trùng CCCD với người đã có sẵn trong CHÍNH đoàn này (không phải toàn hệ thống)
  // — kiểm tra ngay khi biết CCCD, không đợi đến lúc bấm Lưu mới báo.
  const duplicateInDoan = fields.so_cccd
    ? existingHoSo.find((r) => r.nhansu.so_cccd === fields.so_cccd)
    : undefined

  function addFiles(newFiles: File[]) {
    const imgFiles = newFiles.filter((f) => f.type.startsWith('image/'))
    if (imgFiles.length === 0) return
    setFiles((f) => [...f, ...imgFiles])
    setPreviews((p) => [...p, ...imgFiles.map((f) => URL.createObjectURL(f))])
  }

  function removeFile(i: number) {
    setFiles((f) => f.filter((_, idx) => idx !== i))
    setPreviews((p) => p.filter((_, idx) => idx !== i))
  }

  function handlePasteEvent(e: React.ClipboardEvent<HTMLInputElement>) {
    const items = e.clipboardData?.items
    if (!items) return
    const imgFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile()
        if (file) imgFiles.push(file)
      }
    }
    if (imgFiles.length > 0) {
      e.preventDefault()
      addFiles(imgFiles)
    }
  }

  function resetAll() {
    setPhase('pick')
    setFiles([])
    setPreviews([])
    setImages([])
    setSelectedImg(0)
    setFields(emptyAiFields())
    setError('')
  }

  async function handleExtract() {
    if (files.length === 0 || extracting) return
    setExtracting(true)
    setError('')
    // Nén ảnh trước khi gửi — Vercel chặn body > ~4,5MB (lỗi 413 FUNCTION_PAYLOAD_TOO_LARGE)
    const small = await Promise.all(files.map((f) => compressImage(f)))
    const total = small.reduce((s, f) => s + f.size, 0)
    if (total > MAX_UPLOAD_BYTES) {
      setExtracting(false)
      setError(`Ảnh quá nặng (${(total / 1024 / 1024).toFixed(1)}MB sau khi nén) — bớt số ảnh mỗi lần đọc rồi thử lại.`)
      return
    }
    const formData = new FormData()
    small.forEach((f) => formData.append('files', f))
    let res: Response
    let data: { error?: string; images?: typeof images; fields?: AiExtractedFields } = {}
    try {
      res = await fetch(`/api/doan/${doanId}/nhansu-moi/extract`, { method: 'POST', body: formData })
      data = await res.json().catch(() => ({}))
    } catch {
      setExtracting(false)
      setError('Không gửi được ảnh, kiểm tra kết nối mạng rồi thử lại.')
      return
    }
    setExtracting(false)
    if (!res.ok) {
      setError(data.error ?? (res.status === 413 ? 'Ảnh quá nặng — bớt số ảnh mỗi lần đọc rồi thử lại.' : `Có lỗi khi đọc ảnh (mã ${res.status})`))
      return
    }
    setImages(data.images ?? [])
    const f: AiExtractedFields = data.fields ?? {}
    setFields({
      ho_ten: f.ho_ten ?? '',
      so_cccd: f.so_cccd ?? '',
      ngay_sinh: f.ngay_sinh ?? '',
      ngay_cap: f.ngay_cap ?? '',
      noi_cap: f.noi_cap ?? '',
      dia_chi: f.dia_chi ?? '',
      tinh_tp: f.tinh_tp || deriveTinhTp(f.dia_chi),
      so_the_hdv: f.so_the_hdv ?? '',
      loai_the_hdv: f.loai_the_hdv ?? '',
      han_the_hdv: f.han_the_hdv ?? '',
      sdt: f.sdt ?? '',
      ma_so_thue_tncn: f.ma_so_thue_tncn ?? '',
      stk: f.stk ?? '',
      ten_ngan_hang: f.ten_ngan_hang ?? '',
      email: f.email ?? '',
    })
    setPhase('review')
  }

  function setImageKind(i: number, kind: ImageKind) {
    setImages((imgs) => imgs.map((img, idx) => (idx === i ? { ...img, kind } : img)))
  }

  async function saveNhanSu(): Promise<HoSoWithNhanSu | null> {
    if (!fields.ho_ten || saving || duplicateInDoan) return null
    setSaving(true)
    setError('')
    const byKind = (k: ImageKind) => images.find((img) => img.kind === k)?.url ?? null
    const res = await fetch(`/api/doan/${doanId}/nhansu-moi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields,
        loai_nhan_su_id: loaiNhanSuId || undefined,
        anh_cccd_truoc_url: byKind('cccd_truoc'),
        anh_cccd_sau_url: byKind('cccd_sau'),
        anh_the_hdv_url: byKind('the_hdv'),
        anh_xac_nhan_url: byKind('xac_nhan'),
      }),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) {
      setError(data.error ?? 'Có lỗi khi lưu')
      return null
    }
    return data.ho_so as HoSoWithNhanSu
  }

  async function handleSaveAndContinue() {
    const created = await saveNhanSu()
    if (!created) return
    onAdded(created)
    setAddedCount((c) => c + 1)
    resetAll()
  }

  async function handleSaveAndClose() {
    const created = await saveNhanSu()
    if (!created) return
    onAdded(created)
    onClose()
  }

  return (
    <>
      <ModalOverlay className="flex items-center justify-center bg-black/30 px-4">
        <div
          className={`bg-white rounded-2xl shadow-2xl w-full max-h-[90vh] overflow-hidden flex flex-col ${phase === 'review' ? 'max-w-5xl' : 'max-w-lg'}`}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 shrink-0">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Thêm nhân sự</h2>
              {addedCount > 0 && <p className="text-xs text-emerald-600 font-medium">Đã thêm {addedCount} người</p>}
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
              <X size={18} />
            </button>
          </div>

          {phase === 'pick' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-6">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    addFiles(Array.from(e.dataTransfer.files))
                  }}
                  onContextMenu={(e) => danAnh.mo(e, addFiles)}
                  className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-2xl py-8 px-4 text-center hover:border-brand-300 transition-colors"
                >
                  <ImagePlus size={28} className="text-gray-300" />
                  <p className="text-sm text-gray-500">
                    Kéo thả ảnh vào đây, hoặc{' '}
                    <label className="text-brand-600 font-semibold cursor-pointer hover:underline">
                      chọn ảnh
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          addFiles(Array.from(e.target.files ?? []))
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </p>
                  <p className="text-xs text-gray-400 mb-1">CCCD 2 mặt, thẻ HDV, ảnh xác nhận — của 1 người</p>
                  <input
                    type="text"
                    autoFocus
                    onPaste={handlePasteEvent}
                    placeholder="Dán ảnh vào đây: Ctrl+V hoặc chuột phải → Dán"
                    className="w-full max-w-sm text-sm text-center border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400 placeholder:text-gray-400"
                  />
                </div>

                {previews.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 mt-4">
                    {previews.map((src, i) => (
                      <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50 group">
                        {/* eslint-disable-next-line @next/next/no-img-element -- preview ảnh local (blob URL), không phù hợp next/image */}
                        <img src={src} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          className="absolute top-1 right-1 w-5 h-5 flex items-center justify-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {error && <p className="text-xs text-red-500 mt-3">{error}</p>}

                <button
                  type="button"
                  onClick={handleExtract}
                  disabled={files.length === 0 || extracting}
                  className="w-full flex items-center justify-center gap-2 mt-4 bg-accent-500 hover:bg-accent-600 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold transition-colors"
                >
                  {extracting && <Loader2 size={14} className="animate-spin" />}
                  {extracting ? 'Đang đọc ảnh...' : 'Trích xuất thông tin'}
                </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-[380px_1fr] flex-1 min-h-0">
              <div className="space-y-2 overflow-y-auto p-6 border-r border-gray-100">
                  {images[selectedImg] && (
                    <InlineImageViewer
                      url={images[selectedImg].url}
                      kind={images[selectedImg].kind}
                      onKindChange={(k) => setImageKind(selectedImg, k)}
                    />
                  )}
                  <div className="grid grid-cols-4 gap-2">
                    {images.map((img, i) => (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => setSelectedImg(i)}
                        className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                          i === selectedImg ? 'border-brand-500' : 'border-transparent hover:border-gray-300'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail ảnh Supabase Storage (signed URL động) */}
                        <img src={img.url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="min-w-0 space-y-3 overflow-y-auto p-6">
                  {duplicateInDoan && (
                    <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-700 text-xs rounded-xl px-3 py-2.5">
                      <span>
                        <strong>{duplicateInDoan.nhansu.ho_ten}</strong> (CCCD {fields.so_cccd}) đã có trong đoàn này rồi — không thể thêm trùng. Đóng lại và sửa trực tiếp hồ sơ đã có thay vì tạo mới.
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Họ tên">
                      <input value={fields.ho_ten} onChange={(e) => setFields((f) => ({ ...f, ho_ten: e.target.value }))} className={inputCls} />
                    </Field>
                    <Field label="Số CCCD">
                      <input value={fields.so_cccd} onChange={(e) => setFields((f) => ({ ...f, so_cccd: e.target.value }))} className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Loại nhân sự">
                    <div className="flex gap-2">
                      <SelectMenu
                        className="flex-1 min-w-0"
                        value={loaiNhanSuId}
                        onChange={setLoaiNhanSuId}
                        options={loaiNhanSu.list.map((l) => ({ value: l.id, label: l.ten }))}
                      />
                      <button
                        type="button"
                        onClick={() => setCreatingLoai(true)}
                        title="Tạo loại nhân sự mới"
                        className="shrink-0 px-2.5 rounded-xl border border-dashed border-gray-300 text-gray-500 hover:border-brand-400 hover:text-brand-600 transition-colors"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Ngày sinh">
                      <DateInput value={fields.ngay_sinh} onChange={(v) => setFields((f) => ({ ...f, ngay_sinh: v }))} className="w-full" />
                    </Field>
                    <Field label="Địa chỉ">
                      <input value={fields.dia_chi} onChange={(e) => setFields((f) => ({ ...f, dia_chi: e.target.value }))} className={inputCls} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <Field label="Ngày cấp">
                      <DateInput value={fields.ngay_cap} onChange={(v) => setFields((f) => ({ ...f, ngay_cap: v }))} className="w-full" />
                    </Field>
                    <Field label="Nơi cấp">
                      <input value={fields.noi_cap} onChange={(e) => setFields((f) => ({ ...f, noi_cap: e.target.value }))} className={inputCls} />
                    </Field>
                    <Field label="Tỉnh/TP">
                      <input value={fields.tinh_tp} onChange={(e) => setFields((f) => ({ ...f, tinh_tp: e.target.value }))} className={inputCls} />
                    </Field>
                  </div>
                  {isHdv && (
                    <div className="grid grid-cols-3 gap-3">
                      <Field label="Số thẻ HDV">
                        <input value={fields.so_the_hdv} onChange={(e) => setFields((f) => ({ ...f, so_the_hdv: e.target.value }))} className={inputCls} />
                      </Field>
                      <Field label="Loại thẻ">
                        <SelectMenu
                          value={fields.loai_the_hdv}
                          onChange={(v) => setFields((f) => ({ ...f, loai_the_hdv: v }))}
                          options={LOAI_THE_HDV_SELECT}
                        />
                      </Field>
                      <Field label="Hạn thẻ">
                        <DateInput value={fields.han_the_hdv} onChange={(v) => setFields((f) => ({ ...f, han_the_hdv: v }))} className="w-full" />
                      </Field>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-3">
                    <Field label="SĐT">
                      <input value={fields.sdt} onChange={(e) => setFields((f) => ({ ...f, sdt: e.target.value }))} className={inputCls} />
                    </Field>
                    <Field label="Email">
                      <input value={fields.email} onChange={(e) => setFields((f) => ({ ...f, email: e.target.value }))} className={inputCls} />
                    </Field>
                    <Field label="MS thuế TNCN">
                      <input value={fields.ma_so_thue_tncn} onChange={(e) => setFields((f) => ({ ...f, ma_so_thue_tncn: e.target.value }))} className={inputCls} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="STK">
                      <input value={fields.stk} onChange={(e) => setFields((f) => ({ ...f, stk: e.target.value }))} className={inputCls} />
                    </Field>
                    <Field label="Ngân hàng">
                      <NganHangInput value={fields.ten_ngan_hang} onChange={(v) => setFields((f) => ({ ...f, ten_ngan_hang: v }))} className={inputCls} />
                    </Field>
                  </div>

                  {error && <p className="text-xs text-red-500">{error}</p>}

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveAndContinue}
                      disabled={!fields.ho_ten || saving || !!duplicateInDoan}
                      className="flex-1 flex items-center justify-center gap-2 bg-accent-500 hover:bg-accent-600 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold transition-colors"
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      Lưu và thêm nhân sự khác
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAndClose}
                      disabled={!fields.ho_ten || saving || !!duplicateInDoan}
                      className="px-4 py-2.5 rounded-xl border border-accent-300 text-sm font-semibold text-accent-600 hover:bg-accent-50 disabled:opacity-50 transition-colors"
                    >
                      Lưu và đóng
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>
      </ModalOverlay>
      {danAnh.menu}
      {creatingLoai && (
        <CreateLoaiNhanSuModal
          templates={loaiNhanSu.templates}
          onClose={() => setCreatingLoai(false)}
          onCreate={async (ten, ma, mauHopDongIds) => {
            const created = await loaiNhanSu.create(ten, ma, mauHopDongIds)
            if (created) setLoaiNhanSuId(created.id)
            return created
          }}
        />
      )}
    </>
  )
}

function DoanInfoTab({ doan, onSaved }: { doan: Doan; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)

  if (!editing) {
    return (
      <div className="max-w-xl">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
          <ViewField label="Tên đoàn" value={doan.ten_doan} />
          <ViewField label="Loại đoàn" value={doan.loai_doan === 'su_kien' ? 'Sự kiện' : 'Tour'} />
          <ViewField label="Tuyến du lịch" value={doan.hanh_trinh} />
          <div className="grid grid-cols-2 gap-4">
            <ViewField label="Ngày đi" value={formatDateVN(doan.ngay_di)} />
            <ViewField label="Ngày về" value={formatDateVN(doan.ngay_ve)} />
          </div>
          <ViewField label="Số khách dự kiến" value={doan.sl_khach != null ? String(doan.sl_khach) : null} />
          <ViewField label="Điểm đón/trả khách" value={doan.diem_don_tra} />
          <div className="grid grid-cols-2 gap-4">
            <ViewField label="Điều hành phụ trách" value={doan.dieu_hanh_phu_trach} />
            <ViewField label="Điện thoại điều hành" value={doan.dieu_hanh_dien_thoai} />
          </div>
          {doan.loai_doan === 'su_kien' && (
            <>
              <ViewField label="Tên chương trình" value={doan.ten_chuong_trinh} />
              <ViewField label="Thời gian tổ chức" value={doan.thoi_gian_chuong_trinh} />
              <ViewField label="Địa điểm tổ chức" value={doan.dia_diem_chuong_trinh} />
            </>
          )}
        </div>
        <button
          onClick={() => setEditing(true)}
          className="flex items-center gap-1.5 mt-4 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Pencil size={14} /> Sửa
        </button>
      </div>
    )
  }

  return <DoanInfoForm doan={doan} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved() }} />
}

function DoanInfoForm({ doan, onCancel, onSaved }: { doan: Doan; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    ten_doan: doan.ten_doan,
    hanh_trinh: doan.hanh_trinh ?? '',
    ngay_di: doan.ngay_di,
    ngay_ve: doan.ngay_ve ?? '',
    sl_khach: doan.sl_khach?.toString() ?? '',
    loai_doan: doan.loai_doan,
    ten_chuong_trinh: doan.ten_chuong_trinh ?? '',
    thoi_gian_chuong_trinh: doan.thoi_gian_chuong_trinh ?? '',
    dia_diem_chuong_trinh: doan.dia_diem_chuong_trinh ?? '',
    diem_don_tra: doan.diem_don_tra ?? '',
    dieu_hanh_phu_trach: doan.dieu_hanh_phu_trach ?? '',
    dieu_hanh_dien_thoai: doan.dieu_hanh_dien_thoai ?? '',
  })
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    await fetch(`/api/doan/${doan.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ten_doan: form.ten_doan.trim(),
        hanh_trinh: form.hanh_trinh.trim() || null,
        ngay_di: form.ngay_di,
        ngay_ve: form.ngay_ve || null,
        sl_khach: form.sl_khach ? Number(form.sl_khach) : null,
        loai_doan: form.loai_doan,
        ten_chuong_trinh: form.ten_chuong_trinh.trim() || null,
        thoi_gian_chuong_trinh: form.thoi_gian_chuong_trinh.trim() || null,
        dia_diem_chuong_trinh: form.dia_diem_chuong_trinh.trim() || null,
        diem_don_tra: form.diem_don_tra.trim() || null,
        dieu_hanh_phu_trach: form.dieu_hanh_phu_trach.trim() || null,
        dieu_hanh_dien_thoai: form.dieu_hanh_dien_thoai.trim() || null,
      }),
    })
    setSubmitting(false)
    onSaved()
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
        <Field label="Tên đoàn">
          <input
            required
            value={form.ten_doan}
            onChange={(e) => setForm((f) => ({ ...f, ten_doan: e.target.value }))}
            className={inputCls}
          />
        </Field>
        <Field label="Loại đoàn">
          <div className="flex gap-2">
            {(['tour', 'su_kien'] as const).map((lo) => (
              <button
                key={lo}
                type="button"
                onClick={() => setForm((f) => ({ ...f, loai_doan: lo }))}
                className={`flex-1 px-3 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  form.loai_doan === lo ? 'bg-accent-50 border-accent-300 text-accent-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                {lo === 'tour' ? 'Tour' : 'Sự kiện'}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Tuyến du lịch">
          <input
            value={form.hanh_trinh}
            onChange={(e) => setForm((f) => ({ ...f, hanh_trinh: e.target.value }))}
            className={inputCls}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày đi">
            <DateInput value={form.ngay_di} onChange={(v) => setForm((f) => ({ ...f, ngay_di: v }))} className="w-full" />
          </Field>
          <Field label="Ngày về">
            <DateInput value={form.ngay_ve} onChange={(v) => setForm((f) => ({ ...f, ngay_ve: v }))} className="w-full" />
          </Field>
        </div>
        <Field label="Số khách dự kiến">
          <input
            type="number"
            min={0}
            value={form.sl_khach}
            onChange={(e) => setForm((f) => ({ ...f, sl_khach: e.target.value }))}
            className={inputCls}
          />
        </Field>
        <Field label="Điểm đón/trả khách">
          <input
            value={form.diem_don_tra}
            onChange={(e) => setForm((f) => ({ ...f, diem_don_tra: e.target.value }))}
            className={inputCls}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Điều hành phụ trách">
            <input
              value={form.dieu_hanh_phu_trach}
              onChange={(e) => setForm((f) => ({ ...f, dieu_hanh_phu_trach: e.target.value }))}
              className={inputCls}
            />
          </Field>
          <Field label="Điện thoại điều hành">
            <input
              value={form.dieu_hanh_dien_thoai}
              onChange={(e) => setForm((f) => ({ ...f, dieu_hanh_dien_thoai: e.target.value }))}
              className={inputCls}
            />
          </Field>
        </div>
        {form.loai_doan === 'su_kien' && (
          <>
            <Field label="Tên chương trình">
              <input
                value={form.ten_chuong_trinh}
                onChange={(e) => setForm((f) => ({ ...f, ten_chuong_trinh: e.target.value }))}
                className={inputCls}
              />
            </Field>
            <Field label="Thời gian tổ chức">
              <input
                value={form.thoi_gian_chuong_trinh}
                onChange={(e) => setForm((f) => ({ ...f, thoi_gian_chuong_trinh: e.target.value }))}
                className={inputCls}
              />
            </Field>
            <Field label="Địa điểm tổ chức">
              <input
                value={form.dia_diem_chuong_trinh}
                onChange={(e) => setForm((f) => ({ ...f, dia_diem_chuong_trinh: e.target.value }))}
                className={inputCls}
              />
            </Field>
          </>
        )}
      </div>
      <div className="flex items-center gap-3 mt-4">
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center justify-center gap-2 bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          Lưu thay đổi
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
        >
          Huỷ
        </button>
      </div>
    </form>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center text-sm font-semibold border-b-2 transition-colors ${
        active ? 'border-accent-500 text-accent-600' : 'border-transparent text-gray-400 hover:text-gray-600'
      }`}
    >
      {children}
    </button>
  )
}

function FilesTab({ doan, hoSo }: { doan: Doan; hoSo: HoSoWithNhanSu[] }) {
  const withFile = hoSo.filter((r) => r.file_hop_dong_url)
  const withFileIds = withFile.map((r) => r.id).join(',')
  const [latestFileId, setLatestFileId] = useState<Record<string, string>>({})
  const [filterLoaiId, setFilterLoaiId] = useState('')
  const [search, setSearch] = useState('')
  const [downloadMenu, setDownloadMenu] = useState<{ x: number; y: number; href: string } | null>(null)
  const downloadMenuRef = useRef<HTMLDivElement>(null)
  const loaiNhanSu = useLoaiNhanSuList()

  useEffect(() => {
    if (!downloadMenu) return
    const close = (event: MouseEvent) => {
      if (!downloadMenuRef.current?.contains(event.target as Node)) setDownloadMenu(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDownloadMenu(null)
    }
    const closeOnScroll = () => setDownloadMenu(null)
    window.addEventListener('mousedown', close)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [downloadMenu])

  useEffect(() => {
    let cancelled = false
    async function loadLatestFileIds() {
      const ids = withFileIds ? withFileIds.split(',') : []
      const entries = await Promise.all(
        ids.map(async (hoSoId) => {
          const res = await fetch(`/api/ho-so/${hoSoId}/hop-dong-files`)
          if (!res.ok) return null
          const data = await res.json()
          const latest = (data.files as HoSoHopDongFile[] | undefined)?.[0]
          return latest ? ([hoSoId, latest.id] as const) : null
        }),
      )
      if (cancelled) return
      setLatestFileId(Object.fromEntries(entries.filter((e): e is [string, string] => e !== null)))
    }
    void loadLatestFileIds()
    return () => {
      cancelled = true
    }
  }, [withFileIds])

  // Phải gọi trước early-return bên dưới (Rules of Hooks).
  const { widths: ftWidths, startResize: startFtResize } = useResizableColumns('doan-files-tab', Object.fromEntries(FILES_TAB_COLS.map(c => [c.key, c.width])))
  const ftTotalWidth = FILES_TAB_COLS.reduce((sum, c) => sum + (ftWidths[c.key] ?? c.width), 0)

  if (withFile.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-14">Chưa có hợp đồng nào được tạo.</p>
  }

  const filtered = withFile.filter((r) => {
    if (filterLoaiId && r.nhansu.loai_nhan_su_id !== filterLoaiId) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      const matches = r.nhansu.ho_ten.toLowerCase().includes(q) || (r.so_hop_dong ?? '').toLowerCase().includes(q)
      if (!matches) return false
    }
    return true
  })
  // Nhóm theo loại nhân sự (sắp xếp lại) để dòng phân cách nhóm bên dưới ăn khớp,
  // thay vì phụ thuộc thứ tự thêm người ngẫu nhiên như trước.
  const sorted = [...filtered].sort((a, b) => {
    const la = a.nhansu.loai_nhan_su?.ten ?? 'Khác'
    const lb = b.nhansu.loai_nhan_su?.ten ?? 'Khác'
    return la !== lb ? la.localeCompare(lb) : a.nhansu.ho_ten.localeCompare(b.nhansu.ho_ten)
  })
  const groupCounts = new Map<string, number>()
  for (const r of sorted) {
    const key = r.nhansu.loai_nhan_su?.ten ?? 'Khác'
    groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1)
  }

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <div className="relative w-64">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, số hợp đồng..."
            className="w-full pl-8 pr-7 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
          {search && (
            <button onClick={() => setSearch('')} title="Bỏ tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors">
              <X size={13} />
            </button>
          )}
        </div>
        <FilterPicker
          label="Loại nhân sự"
          value={filterLoaiId}
          onChange={setFilterLoaiId}
          options={loaiNhanSu.list.map((l) => ({ value: l.id, label: l.ten }))}
        />
      </div>

      <div className="bg-white border border-gray-200 shadow-sm overflow-hidden overflow-x-auto">
        <table className="tour-accounting-grid text-sm border-collapse fixed-cols-table" style={{ tableLayout: 'fixed', width: ftTotalWidth }}>
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              {FILES_TAB_COLS.map((c) => (
                <th key={c.key} style={{ width: ftWidths[c.key] ?? c.width }}
                  className="relative text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap overflow-hidden select-none">
                  {c.label}
                  <div className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-brand-400/50 active:bg-brand-500/60 z-10" onMouseDown={e => startFtResize(c.key, e)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sorted.map((r, i) => {
              const loaiTen = r.nhansu.loai_nhan_su?.ten ?? 'Khác'
              const prevLoaiTen = i > 0 ? (sorted[i - 1].nhansu.loai_nhan_su?.ten ?? 'Khác') : null
              return (
                <Fragment key={r.id}>
                  {loaiTen !== prevLoaiTen && (
                    <tr className="bg-gray-50">
                      <td colSpan={4} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        {loaiTen}{' '}
                        <span className="font-normal normal-case text-gray-300">({groupCounts.get(loaiTen)})</span>
                      </td>
                    </tr>
                  )}
                  <tr className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3 font-semibold text-gray-900">{r.nhansu.ho_ten}</td>
                    <td className="px-4 py-3 text-gray-600">{r.so_hop_dong || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDateVN(r.ngay_ky)}</td>
                    <td className="px-4 py-3">
                      {latestFileId[r.id] ? (
                        <a
                          href={`/api/ho-so/${r.id}/hop-dong-files/${latestFileId[r.id]}/download`}
                          onContextMenu={(event) => {
                            event.preventDefault()
                            setDownloadMenu({
                              x: event.clientX,
                              y: event.clientY,
                              href: `/api/ho-so/${r.id}/hop-dong-files/${latestFileId[r.id]}/download`,
                            })
                          }}
                          className="flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline"
                        >
                          <FileText size={13} /> {buildContractFileName(doan, r)}
                        </a>
                      ) : (
                        <span className="flex items-center gap-1.5 text-xs font-medium text-gray-400">
                          <FileText size={13} /> {buildContractFileName(doan, r)}
                        </span>
                      )}
                    </td>
                  </tr>
                </Fragment>
              )
            })}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-14 text-center text-gray-400">
                  Không tìm thấy hợp đồng nào khớp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {downloadMenu && typeof document !== 'undefined' && createPortal(
        <div
          ref={downloadMenuRef}
          className="fixed z-[250] w-44 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-xl"
          style={{
            left: Math.min(downloadMenu.x, window.innerWidth - 180),
            top: Math.min(downloadMenu.y, window.innerHeight - 52),
          }}
        >
          <a
            href={downloadMenu.href}
            onClick={() => setDownloadMenu(null)}
            className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            <Download size={13} className="text-gray-400" /> Tải xuống
          </a>
        </div>,
        document.body,
      )}
    </div>
  )
}

const DETAIL_IMAGE_FIELDS = [
  { key: 'anh_cccd_truoc_url', label: 'CCCD mặt trước' },
  { key: 'anh_cccd_sau_url', label: 'CCCD mặt sau' },
  { key: 'anh_the_hdv_url', label: 'Thẻ HDV' },
  { key: 'anh_xac_nhan_url', label: 'Xác nhận' },
] as const

function nhansuFormFrom(hoSo: HoSoWithNhanSu) {
  const n = hoSo.nhansu
  return {
    so_cccd: n.so_cccd ?? '',
    ngay_sinh: n.ngay_sinh ?? '',
    ngay_cap: n.ngay_cap ?? '',
    noi_cap: n.noi_cap ?? '',
    dia_chi: n.dia_chi ?? '',
    tinh_tp: n.tinh_tp ?? '',
    ma_so_thue_tncn: n.ma_so_thue_tncn ?? '',
    so_the_hdv: n.so_the_hdv ?? '',
    loai_the_hdv: n.loai_the_hdv ?? '',
    han_the_hdv: n.han_the_hdv ?? '',
    sdt: n.sdt ?? '',
    email: n.email ?? '',
    stk: n.stk ?? '',
    ten_ngan_hang: n.ten_ngan_hang ?? '',
    loai_nhan_su_id: n.loai_nhan_su_id ?? '',
  }
}

function hsFormFrom(hoSo: HoSoWithNhanSu, doan: Doan) {
  return {
    so_hop_dong: hoSo.so_hop_dong ?? '',
    ngay_ky: hoSo.ngay_ky ?? '',
    // Mặc định lấy ngày đi/về của đoàn — kế toán chỉ sửa riêng khi người này
    // tham gia lệch ngày so với cả đoàn.
    ngay_dich_vu: hoSo.ngay_dich_vu ?? doan.ngay_di ?? '',
    ngay_ket_thuc: hoSo.ngay_ket_thuc ?? doan.ngay_ve ?? '',
    so_ngay_cong_tac: hoSo.so_ngay_cong_tac?.toString() ?? '',
    ctp_ngay_thuc_nhan:
      hoSo.chi_tra != null && hoSo.so_ngay_cong_tac
        ? String(Math.round(hoSo.chi_tra / hoSo.so_ngay_cong_tac))
        : '',
    loai_hop_dong: hoSo.loai_hop_dong ?? '',
    tinh_trang_thanh_toan: hoSo.tinh_trang_thanh_toan ?? '',
    trang_thai: hoSo.trang_thai,
  }
}

function HoSoDetailModal({
  hoSo,
  doan,
  onClose,
  onSaved,
  onExported,
}: {
  hoSo: HoSoWithNhanSu
  doan: Doan
  onClose: () => void
  onSaved: (updated: HoSoWithNhanSu) => void
  onExported: (updated: HoSoWithNhanSu) => void
}) {
  const n = hoSo.nhansu
  const { user } = useAuth()
  // Tách riêng trạng thái sửa của từng tab — Sửa/Huỷ/Lưu ở tab "Ảnh & thông
  // tin" chỉ ghi nhansu, ở tab "Hợp đồng" chỉ ghi ho_so, không đụng nhau.
  const [editingInfo, setEditingInfo] = useState(false)
  const [editingHopDong, setEditingHopDong] = useState(false)
  const [submittingInfo, setSubmittingInfo] = useState(false)
  const [submittingHopDong, setSubmittingHopDong] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [files, setFiles] = useState<HoSoHopDongFile[]>([])
  // Kế toán thường chỉ xem file mới nhất; super admin xem được toàn bộ lịch sử đã xuất.
  const visibleFiles = user?.is_super_admin ? files : files.slice(0, 1)
  // Chuột phải vào 1 file hợp đồng: Tải xuống (ai cũng có), Xóa (chỉ super admin)
  const [fileCtxMenu, setFileCtxMenu] = useState<{ file: HoSoHopDongFile; x: number; y: number } | null>(null)
  const fileCtxMenuRef = useRef<HTMLDivElement>(null)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  useEffect(() => {
    if (!fileCtxMenu) return
    function h(e: MouseEvent) { if (fileCtxMenuRef.current && !fileCtxMenuRef.current.contains(e.target as Node)) setFileCtxMenu(null) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [fileCtxMenu])
  const [templates, setTemplates] = useState<HopDongTemplate[]>([])
  const [templateId, setTemplateId] = useState('')
  const [creatingLoai, setCreatingLoai] = useState(false)
  const loaiNhanSu = useLoaiNhanSuList()

  const [nhansu, setNhansu] = useState(() => nhansuFormFrom(hoSo))
  const [hs, setHs] = useState(() => hsFormFrom(hoSo, doan))

  const [detailTab, setDetailTab] = useState<'info' | 'hopdong'>('info')

  // Panel trượt vào từ mép phải — bắt đầu ở trạng thái ẩn (translate-x-full)
  // rồi bật `visible` ngay sau khi mount (rAF, không phải effect chạy đồng
  // bộ) để trình duyệt kịp paint frame đầu tiên trước khi áp transition,
  // nếu không animation sẽ không chạy (đổi thẳng từ ẩn sang hiện cùng 1 frame).
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  // Thẻ HDV chỉ có ý nghĩa với loại nhân sự HDV — xem chú thích ở AddNhanSuModal.
  // Lúc đang sửa lấy theo lựa chọn hiện tại (nhansu.loai_nhan_su_id), lúc chỉ xem
  // lấy theo n.loai_nhan_su đã load sẵn từ API.
  const selectedLoaiMa = (editingInfo ? loaiNhanSu.list.find((l) => l.id === nhansu.loai_nhan_su_id)?.ma : n.loai_nhan_su?.ma) ?? ''
  const isHdv = selectedLoaiMa.toUpperCase() === 'HDV'
  // Nhóm múa đi theo sự kiện (có "Thời gian tổ chức" riêng ở cấp đoàn, xem
  // ten_chuong_trinh/thoi_gian_chuong_trinh/dia_diem_chuong_trinh ở Doan),
  // không có "ngày đi/ngày về" riêng theo từng người như HDV/MC/NS đi tour.
  const isNhomMua = selectedLoaiMa.toUpperCase() === 'NHOM_MUA'

  const loadFiles = useCallback(async () => {
    const res = await fetch(`/api/ho-so/${hoSo.id}/hop-dong-files`)
    if (res.ok) {
      const data = await res.json()
      setFiles(data.files)
    }
  }, [hoSo.id])

  function downloadFile(file: HoSoHopDongFile) {
    const a = document.createElement('a')
    a.href = `/api/ho-so/${hoSo.id}/hop-dong-files/${file.id}/download`
    a.click()
  }

  async function handleDeleteFile(file: HoSoHopDongFile) {
    const ok = await confirm({
      title: `Xoá file "${file.file_name ?? 'này'}"?`,
      message: 'Không thể khôi phục sau khi xoá.',
      confirmLabel: 'Xoá',
      tone: 'danger',
    })
    if (!ok) return
    const res = await fetch(`/api/ho-so/${hoSo.id}/hop-dong-files/${file.id}`, { method: 'DELETE' })
    if (res.ok) setFiles((fs) => fs.filter((f) => f.id !== file.id))
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải lịch sử file khi mở modal, pattern chuẩn cho fetch-on-mount
    void loadFiles()
  }, [loadFiles])

  useEffect(() => {
    async function loadTemplates() {
      const res = await fetch('/api/hop-dong-templates')
      if (!res.ok) return
      const data = await res.json()
      const list = ((data.templates ?? []) as HopDongTemplate[]).filter((t) => t.is_active)
      setTemplates(list)
      const ma = n.loai_nhan_su?.ma?.toLowerCase() ?? ''
      const matched = list.find((t) => t.loai?.toLowerCase() === ma)
      setTemplateId((matched ?? list[0])?.id ?? '')
    }
    void loadTemplates()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- n.loai_nhan_su gắn với hoSo.id, chỉ cần chạy lại khi đổi hồ sơ đang xem
  }, [hoSo.id])

  async function handleExport() {
    if (exporting) return
    setExporting(true)
    setExportError('')
    const res = await fetch(`/api/ho-so/${hoSo.id}/xuat-hop-dong`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_id: templateId || undefined }),
    })
    const data = await res.json()
    setExporting(false)
    if (!res.ok) {
      setExportError(data.error ?? 'Có lỗi xảy ra')
      return
    }
    onExported(data.ho_so)
    loadFiles()
  }

  function startEditingInfo() {
    setNhansu(nhansuFormFrom(hoSo))
    setEditingInfo(true)
  }

  function startEditingHopDong() {
    setHs(hsFormFrom(hoSo, doan))
    setEditingHopDong(true)
  }

  // Kế toán chỉ gõ công tác phí thực nhận/ngày (a1, vd 800k) — các cột còn lại
  // tự tính ra để khớp đúng công thức thuế đã áp dụng ở server (10%/90% nếu
  // >= 5 triệu/lần theo NĐ 253/2026, dưới ngưỡng thì không khấu trừ gì — xem
  // tinhGrossTuNet ở lib/tax.ts).
  const soNgay = Number(hs.so_ngay_cong_tac) || 0
  const ctpNgayThucNhan = Number(hs.ctp_ngay_thuc_nhan) || 0
  const chiTra = ctpNgayThucNhan * soNgay
  const soTienChiTra = chiTra > 0 ? tinhGrossTuNet(chiTra) : 0
  const thueNop = soTienChiTra - chiTra
  const donGiaNgay = soNgay > 0 ? Math.round(soTienChiTra / soNgay) : 0

  async function handleSubmitInfo(e: React.FormEvent) {
    e.preventDefault()
    if (submittingInfo) return
    setSubmittingInfo(true)
    const res = await fetch(`/api/ho-so/${hoSo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nhansu: {
          so_cccd: nhansu.so_cccd || null,
          ngay_sinh: nhansu.ngay_sinh || null,
          ngay_cap: nhansu.ngay_cap || null,
          noi_cap: nhansu.noi_cap || null,
          dia_chi: nhansu.dia_chi || null,
          tinh_tp: nhansu.tinh_tp || null,
          ma_so_thue_tncn: nhansu.ma_so_thue_tncn || null,
          so_the_hdv: nhansu.so_the_hdv || null,
          loai_the_hdv: nhansu.loai_the_hdv || null,
          han_the_hdv: nhansu.han_the_hdv || null,
          sdt: nhansu.sdt || null,
          email: nhansu.email || null,
          stk: nhansu.stk || null,
          ten_ngan_hang: nhansu.ten_ngan_hang || null,
          loai_nhan_su_id: nhansu.loai_nhan_su_id || null,
        },
      }),
    })
    const data = await res.json()
    setSubmittingInfo(false)
    if (res.ok) {
      setEditingInfo(false)
      onSaved(data.ho_so)
    }
  }

  async function handleSubmitHopDong(e: React.FormEvent) {
    e.preventDefault()
    if (submittingHopDong) return
    setSubmittingHopDong(true)
    const res = await fetch(`/api/ho-so/${hoSo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ho_so: {
          so_hop_dong: hs.so_hop_dong || null,
          ngay_ky: hs.ngay_ky || null,
          ngay_dich_vu: hs.ngay_dich_vu || null,
          ngay_ket_thuc: hs.ngay_ket_thuc || null,
          so_ngay_cong_tac: hs.so_ngay_cong_tac ? Number(hs.so_ngay_cong_tac) : null,
          don_gia_ngay: soTienChiTra > 0 ? donGiaNgay : null,
          so_tien_chi_tra: soTienChiTra > 0 ? soTienChiTra : null,
          loai_hop_dong: hs.loai_hop_dong || null,
          tinh_trang_thanh_toan: hs.tinh_trang_thanh_toan || null,
          trang_thai: hs.trang_thai,
        },
      }),
    })
    const data = await res.json()
    setSubmittingHopDong(false)
    if (res.ok) {
      setEditingHopDong(false)
      onSaved(data.ho_so)
    }
  }

  return (
    <ModalOverlay className="flex justify-end">
      {/* Nền mờ tách riêng (mờ dần theo `visible`) để panel chỉ trượt vào, không
          mờ theo; không đóng khi bấm ra ngoài — chỉ nút X. */}
      <div className={`absolute inset-0 bg-black/30 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} />
      {/* Khung ngoài trượt (không phải khung trắng bên trong — khung đó overflow-hidden sẽ cắt mất nút > ở rìa trái) */}
      <div
        className={`relative flex h-full max-w-full sm:max-w-[calc(100%-2rem)] transition-transform duration-300 ease-out ${
          visible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <SlideOverClose onClose={onClose} />
        <div className="bg-white shadow-2xl w-screen max-w-5xl h-full overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 shrink-0">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                <span className="text-gray-400 font-semibold">{n.loai_nhan_su?.ma || 'NS'}:</span> {n.ho_ten}
              </h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
              <X size={18} />
            </button>
          </div>

          <div className="flex items-center gap-1 px-6 border-b border-gray-200 shrink-0">
            {([
              { key: 'info', label: 'Ảnh & thông tin' },
              { key: 'hopdong', label: 'Hợp đồng' },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setDetailTab(t.key)}
                className={`px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                  detailTab === t.key ? 'border-accent-500 text-accent-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitInfo} className={`flex-1 min-h-0 flex flex-col ${detailTab === 'info' ? '' : 'hidden'}`}>
            <div className="grid md:grid-cols-[40%_1fr] flex-1 min-h-0">
            <div className="overflow-y-auto p-6 border-r border-gray-100">
              <ImagePanel hoSo={hoSo} onUploaded={onSaved} />
            </div>

            <div className="space-y-6 min-w-0 overflow-y-auto p-6">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Phân loại</p>
                  <InfoField
                    editing={editingInfo}
                    label="Loại nhân sự"
                    value={loaiNhanSu.list.find((l) => l.id === n.loai_nhan_su_id)?.ten ?? null}
                    input={
                      <div className="flex gap-2">
                        <SelectMenu
                          className="flex-1 min-w-0"
                          value={nhansu.loai_nhan_su_id}
                          onChange={(v) => setNhansu((f) => ({ ...f, loai_nhan_su_id: v }))}
                          options={loaiNhanSu.list.map((l) => ({ value: l.id, label: l.ten }))}
                        />
                        <button
                          type="button"
                          onClick={() => setCreatingLoai(true)}
                          title="Tạo loại nhân sự mới"
                          className="shrink-0 px-2.5 rounded-xl border border-dashed border-gray-300 text-gray-500 hover:border-brand-400 hover:text-brand-600 transition-colors"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    }
                  />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">CCCD</p>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <InfoField
                        editing={editingInfo}
                        label="Số CCCD"
                        value={n.so_cccd}
                        mono
                        input={<input value={nhansu.so_cccd} onChange={(e) => setNhansu((f) => ({ ...f, so_cccd: e.target.value }))} className={inputCls} />}
                      />
                      <InfoField
                        editing={editingInfo}
                        label="Ngày sinh"
                        value={formatDateVN(n.ngay_sinh)}
                        input={<DateInput value={nhansu.ngay_sinh} onChange={(v) => setNhansu((f) => ({ ...f, ngay_sinh: v }))} className="w-full" />}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <InfoField
                        editing={editingInfo}
                        label="Ngày cấp"
                        value={formatDateVN(n.ngay_cap)}
                        input={<DateInput value={nhansu.ngay_cap} onChange={(v) => setNhansu((f) => ({ ...f, ngay_cap: v }))} className="w-full" />}
                      />
                      <InfoField
                        editing={editingInfo}
                        label="Nơi cấp"
                        value={n.noi_cap}
                        input={<input value={nhansu.noi_cap} onChange={(e) => setNhansu((f) => ({ ...f, noi_cap: e.target.value }))} className={inputCls} />}
                      />
                    </div>
                    <InfoField
                      editing={editingInfo}
                      label="Địa chỉ"
                      value={n.dia_chi}
                      input={<input value={nhansu.dia_chi} onChange={(e) => setNhansu((f) => ({ ...f, dia_chi: e.target.value }))} className={inputCls} />}
                    />
                    <InfoField
                      editing={editingInfo}
                      label="Tỉnh/TP"
                      value={n.tinh_tp}
                      input={<input value={nhansu.tinh_tp} onChange={(e) => setNhansu((f) => ({ ...f, tinh_tp: e.target.value }))} className={inputCls} />}
                    />
                  </div>
                </div>
                {isHdv && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Thẻ HDV</p>
                    <div className="grid grid-cols-3 gap-4">
                      <InfoField
                        editing={editingInfo}
                        label="Số thẻ"
                        value={n.so_the_hdv}
                        input={<input value={nhansu.so_the_hdv} onChange={(e) => setNhansu((f) => ({ ...f, so_the_hdv: e.target.value }))} className={inputCls} />}
                      />
                      <InfoField
                        editing={editingInfo}
                        label="Loại thẻ"
                        value={n.loai_the_hdv}
                        input={
                          <SelectMenu
                            value={nhansu.loai_the_hdv}
                            onChange={(v) => setNhansu((f) => ({ ...f, loai_the_hdv: v }))}
                            options={LOAI_THE_HDV_SELECT}
                          />
                        }
                      />
                      <InfoField
                        editing={editingInfo}
                        label="Hạn thẻ"
                        value={formatDateVN(n.han_the_hdv)}
                        input={<DateInput value={nhansu.han_the_hdv} onChange={(v) => setNhansu((f) => ({ ...f, han_the_hdv: v }))} className="w-full" />}
                      />
                    </div>
                  </div>
                )}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Liên hệ</p>
                  <div className="grid grid-cols-2 gap-4">
                    <InfoField
                      editing={editingInfo}
                      label="SĐT"
                      value={n.sdt}
                      input={<input value={nhansu.sdt} onChange={(e) => setNhansu((f) => ({ ...f, sdt: e.target.value }))} className={inputCls} />}
                    />
                    <InfoField
                      editing={editingInfo}
                      label="Email"
                      value={n.email}
                      input={<input value={nhansu.email} onChange={(e) => setNhansu((f) => ({ ...f, email: e.target.value }))} className={inputCls} />}
                    />
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Ngân hàng</p>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <InfoField
                        editing={editingInfo}
                        label="STK"
                        value={n.stk}
                        input={<input value={nhansu.stk} onChange={(e) => setNhansu((f) => ({ ...f, stk: e.target.value }))} className={inputCls} />}
                      />
                      <InfoField
                        editing={editingInfo}
                        label="Ngân hàng"
                        value={n.ten_ngan_hang}
                        input={<NganHangInput value={nhansu.ten_ngan_hang} onChange={(v) => setNhansu((f) => ({ ...f, ten_ngan_hang: v }))} className={inputCls} />}
                      />
                    </div>
                    <InfoField
                      editing={editingInfo}
                      label="MS thuế TNCN"
                      value={n.ma_so_thue_tncn}
                      input={<input value={nhansu.ma_so_thue_tncn} onChange={(e) => setNhansu((f) => ({ ...f, ma_so_thue_tncn: e.target.value }))} className={inputCls} />}
                    />
                  </div>
                </div>
            </div>
            </div>
            <div className="shrink-0 border-t border-gray-200 px-6 py-3 flex items-center justify-end gap-2">
              {editingInfo ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingInfo(false)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingInfo}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                  >
                    {submittingInfo && <Loader2 size={13} className="animate-spin" />}
                    Lưu
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startEditingInfo}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  <Pencil size={13} /> Sửa
                </button>
              )}
            </div>
          </form>

          <form onSubmit={handleSubmitHopDong} className={`flex-1 min-h-0 flex flex-col ${detailTab === 'hopdong' ? '' : 'hidden'}`}>
            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">Hợp đồng</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    label="Số hợp đồng"
                    value={hoSo.so_hop_dong}
                    input={<input placeholder="VD: 015/2026/HĐHDV" value={hs.so_hop_dong} onChange={(e) => setHs((f) => ({ ...f, so_hop_dong: e.target.value }))} className={inputCls} />}
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    label="Ngày ký"
                    value={formatDateVN(hoSo.ngay_ky)}
                    input={<DateInput value={hs.ngay_ky} onChange={(v) => setHs((f) => ({ ...f, ngay_ky: v }))} className="w-full" />}
                  />
                </div>
                {!isNhomMua && (
                  <div className="grid sm:grid-cols-2 gap-4 mt-4">
                    <InfoField
                      editing={editingHopDong}
                      stacked
                      label="Ngày đi"
                      value={formatDateVN(hoSo.ngay_dich_vu)}
                      input={<DateInput value={hs.ngay_dich_vu} onChange={(v) => setHs((f) => ({ ...f, ngay_dich_vu: v }))} className="w-full" />}
                    />
                    <InfoField
                      editing={editingHopDong}
                      stacked
                      label="Ngày về"
                      value={formatDateVN(hoSo.ngay_ket_thuc)}
                      input={<DateInput value={hs.ngay_ket_thuc} onChange={(v) => setHs((f) => ({ ...f, ngay_ket_thuc: v }))} className="w-full" />}
                    />
                  </div>
                )}
                <div className="grid sm:grid-cols-3 gap-4 mt-4">
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="CTP/ngày (thực nhận)"
                    value={hoSo.chi_tra != null && hoSo.so_ngay_cong_tac ? Math.round(hoSo.chi_tra / hoSo.so_ngay_cong_tac).toLocaleString('vi-VN') : null}
                    input={
                      <MoneyChipInput
                        value={hs.ctp_ngay_thuc_nhan}
                        onChange={(digits) => setHs((f) => ({ ...f, ctp_ngay_thuc_nhan: digits }))}
                        placeholder="VD: 800.000"
                      />
                    }
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="Số ngày công tác"
                    value={hoSo.so_ngay_cong_tac?.toString() ?? null}
                    input={
                      <DayChipInput
                        value={hs.so_ngay_cong_tac}
                        onChange={(v) => setHs((f) => ({ ...f, so_ngay_cong_tac: v }))}
                      />
                    }
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="Tổng thực nhận"
                    value={hoSo.chi_tra?.toLocaleString('vi-VN') ?? null}
                    emphasize
                    input={
                      <input
                        readOnly
                        value={soTienChiTra > 0 ? chiTra.toLocaleString('vi-VN') : ''}
                        className="w-full text-sm border border-gray-200 bg-gray-50 text-red-600 font-bold rounded-xl px-3 py-2 cursor-not-allowed"
                      />
                    }
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="CTP/ngày"
                    value={hoSo.don_gia_ngay?.toLocaleString('vi-VN') ?? null}
                    input={<input readOnly value={donGiaNgay > 0 ? donGiaNgay.toLocaleString('vi-VN') : ''} className={readOnlyInputCls} />}
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="Thuế TNCN"
                    value={hoSo.thue_nop?.toLocaleString('vi-VN') ?? null}
                    input={<input readOnly value={soTienChiTra > 0 ? thueNop.toLocaleString('vi-VN') : ''} className={readOnlyInputCls} />}
                  />
                  <InfoField
                    editing={editingHopDong}
                    stacked
                    right
                    label="Tổng CTP"
                    value={hoSo.so_tien_chi_tra?.toLocaleString('vi-VN') ?? null}
                    input={<input readOnly value={soTienChiTra > 0 ? soTienChiTra.toLocaleString('vi-VN') : ''} className={readOnlyInputCls} />}
                  />
                  {/* Trạng thái: ẩn tạm trong modal chi tiết, sẽ hiện lại sau. Vẫn hiện ở cột Trạng thái trên bảng Nhân sự. */}
                </div>
              </div>

              <div className="border-t border-gray-100 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">File hợp đồng</p>
                  <div className="flex items-center gap-2">
                    <SelectMenu
                      size="sm"
                      className="w-56"
                      value={templateId}
                      onChange={setTemplateId}
                      disabled={templates.length === 0}
                      placeholder="Chưa có biểu mẫu"
                      options={templates.map((t) => ({ value: t.id, label: t.ten }))}
                    />
                    <button
                      type="button"
                      onClick={handleExport}
                      disabled={exporting || !templateId}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                    >
                      {exporting && <Loader2 size={13} className="animate-spin" />}
                      Xuất hợp đồng (.docx)
                    </button>
                  </div>
                </div>
                {exportError && <p className="text-xs text-red-500 mb-2">{exportError}</p>}
                {visibleFiles.length === 0 ? (
                  <p className="text-xs text-gray-400">Chưa có file nào được xuất.</p>
                ) : (
                  <div className="space-y-1.5">
                    {visibleFiles.map((f, i) => (
                      <div
                        key={f.id}
                        onContextMenu={(e) => { e.preventDefault(); setFileCtxMenu({ file: f, x: e.clientX, y: e.clientY }) }}
                        title="Chuột phải để tải xuống"
                        className="flex items-center justify-between px-3 py-2 rounded-xl border border-gray-200 text-xs hover:bg-gray-50 transition-colors cursor-context-menu"
                      >
                        <span className="flex items-center gap-1.5 text-brand-600 font-medium truncate">
                          <FileText size={13} className="shrink-0" /> {f.file_name ?? 'Xem file'}
                          {/* File cũ hơn bản mới nhất = lịch sử chỉ Super Admin thấy (xem visibleFiles) */}
                          {i > 0 && <SaBadge />}
                        </span>
                        <span className="text-gray-400">
                          {new Date(f.created_at).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0 border-t border-gray-200 px-6 py-3 flex items-center justify-end gap-2">
              {editingHopDong ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingHopDong(false)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingHopDong}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-500 hover:bg-accent-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                  >
                    {submittingHopDong && <Loader2 size={13} className="animate-spin" />}
                    Lưu
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startEditingHopDong}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  <Pencil size={13} /> Sửa
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
      {creatingLoai && (
        <CreateLoaiNhanSuModal
          templates={loaiNhanSu.templates}
          onClose={() => setCreatingLoai(false)}
          onCreate={async (ten, ma, mauHopDongIds) => {
            const created = await loaiNhanSu.create(ten, ma, mauHopDongIds)
            if (created) setNhansu((f) => ({ ...f, loai_nhan_su_id: created.id }))
            return created
          }}
        />
      )}
      {fileCtxMenu && (
        <div
          ref={fileCtxMenuRef}
          className="fixed z-[200] w-44 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden py-1"
          style={{ left: Math.min(fileCtxMenu.x, window.innerWidth - 180), top: Math.min(fileCtxMenu.y, window.innerHeight - 100) }}
        >
          <button
            onClick={() => { downloadFile(fileCtxMenu.file); setFileCtxMenu(null) }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Download size={13} className="text-gray-400" /> Tải xuống
          </button>
          {user?.is_super_admin && (
            <button
              onClick={() => { const f = fileCtxMenu.file; setFileCtxMenu(null); void handleDeleteFile(f) }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-500 hover:bg-red-50 transition-colors border-t border-gray-100 mt-1"
            >
              <Trash2 size={13} /> Xóa
              <SaBadge />
            </button>
          )}
        </div>
      )}
      {confirmDialog}
    </ModalOverlay>
  )
}

function ImagePanel({
  hoSo,
  onUploaded,
}: {
  hoSo: HoSoWithNhanSu
  onUploaded: (updated: HoSoWithNhanSu) => void
}) {
  const [uploadingField, setUploadingField] = useState<string | null>(null)
  const [selectedIdx, setSelectedIdx] = useState(() => {
    const idx = DETAIL_IMAGE_FIELDS.findIndex((f) => hoSo[f.key])
    return idx >= 0 ? idx : 0
  })

  async function handleUpload(field: string, file: File) {
    setUploadingField(field)
    const formData = new FormData()
    formData.append('field', field)
    formData.append('file', file)
    const res = await fetch(`/api/ho-so/${hoSo.id}/anh`, { method: 'POST', body: formData })
    setUploadingField(null)
    if (res.ok) {
      const data = await res.json()
      onUploaded(data.ho_so)
    }
  }

  const selected = DETAIL_IMAGE_FIELDS[selectedIdx]
  const selectedUrl = hoSo[selected.key]
  const selectedViewUrl = `/api/ho-so/${hoSo.id}/anh/${selected.key}`
  const selectedUploading = uploadingField === selected.key

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Ảnh hồ sơ</p>

      {selectedUrl ? (
        <InlineImageViewer url={selectedViewUrl} label={selected.label} />
      ) : (
        <div className="h-72 rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center gap-2 text-gray-300">
          <FileText size={24} />
          <label className="text-xs text-brand-600 font-semibold cursor-pointer hover:underline">
            {selectedUploading ? 'Đang tải...' : `Tải ${selected.label}`}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={selectedUploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleUpload(selected.key, file)
                e.target.value = ''
              }}
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        {DETAIL_IMAGE_FIELDS.map((f, i) => {
          const url = hoSo[f.key]
          const uploading = uploadingField === f.key
          return (
            <div key={f.key} className="relative group">
              <button
                type="button"
                onClick={() => setSelectedIdx(i)}
                className={`w-full aspect-square rounded-lg overflow-hidden border-2 flex items-center justify-center transition-colors ${
                  i === selectedIdx ? 'border-brand-500' : 'border-transparent hover:border-gray-300'
                } ${url ? 'bg-gray-50' : 'border-dashed border-gray-200 bg-gray-50'}`}
              >
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- API cùng origin ký lại URL private rồi redirect tới Storage
                  <img src={`/api/ho-so/${hoSo.id}/anh/${f.key}`} alt={f.label} className="w-full h-full object-cover" />
                ) : (
                  <FileText size={16} className="text-gray-300" />
                )}
              </button>
              <label className="absolute bottom-1 right-1 flex items-center justify-center w-5 h-5 rounded-md bg-white/90 border border-gray-200 text-gray-500 hover:text-brand-600 shadow-sm transition-colors cursor-pointer opacity-0 group-hover:opacity-100">
                {uploading ? <Loader2 size={10} className="animate-spin" /> : <Upload size={10} />}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleUpload(f.key, file)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ViewField({
  label,
  value,
  mono,
  emphasize,
  right,
}: {
  label: string
  value?: string | null
  mono?: boolean
  emphasize?: boolean
  stacked?: boolean
  right?: boolean
}) {
  return (
    <div>
      <p className={`text-[10px] font-bold uppercase tracking-widest mb-1 ${emphasize ? 'text-red-500' : 'text-gray-400'} ${right ? 'text-right' : ''}`}>{label}</p>
      <div
        className={`min-w-0 truncate text-sm border border-gray-200 rounded-xl bg-gray-50 px-3 py-2 ${right ? 'text-right' : ''} ${
          emphasize ? 'text-red-600 font-bold' : mono ? 'font-mono text-gray-900' : 'font-medium text-gray-900'
        }`}
      >
        {value || <span className="text-gray-300 font-normal">—</span>}
      </div>
    </div>
  )
}

function InfoField({
  editing,
  label,
  value,
  mono,
  emphasize,
  stacked,
  right,
  input,
}: {
  editing: boolean
  label: string
  value?: string | null
  mono?: boolean
  emphasize?: boolean
  stacked?: boolean
  right?: boolean
  input: React.ReactNode
}) {
  return editing ? (
    <Field label={label} emphasize={emphasize} right={right}>
      {input}
    </Field>
  ) : (
    <ViewField label={label} value={value} mono={mono} emphasize={emphasize} stacked={stacked} right={right} />
  )
}

const inputCls =
  'w-full text-sm border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400'

const readOnlyInputCls = 'w-full text-sm border border-gray-200 bg-gray-50 text-gray-500 rounded-xl px-3 py-2 cursor-not-allowed'

function Field({
  label,
  children,
  emphasize,
  right,
}: {
  label: string
  children: React.ReactNode
  emphasize?: boolean
  right?: boolean
}) {
  return (
    <div>
      <label className={`block text-xs font-semibold mb-1 ${emphasize ? 'text-red-500' : 'text-gray-500'} ${right ? 'text-right' : ''}`}>
        {label}
      </label>
      <div className={right ? '[&_input]:text-right' : undefined}>{children}</div>
    </div>
  )
}
