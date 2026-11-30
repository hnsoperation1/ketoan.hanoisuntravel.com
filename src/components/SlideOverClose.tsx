'use client'

import { ChevronRight } from 'lucide-react'

// Nút đóng ">" dính RÌA TRÁI slide-over (quy tắc chung toàn ERP, 2026-11-30): MỌI slide-over phải có nút này, bên cạnh nút X
// ở đầu khung, dùng CHUNG hàm đóng với nút X. Đặt ngay trong khung trượt; khung phải `relative`/`absolute` và KHÔNG
// overflow-hidden / overflow-auto trên chính nó (nút nhô ra ngoài mép trái sẽ bị cắt).
// - Khung rộng tối đa (max-w-4xl trở lên): thêm `sm:w-[calc(100%-2rem)]` để màn hẹp vẫn chừa chỗ cho nút.
// - `inside`: khung phủ kín vùng nội dung, không còn mép trống bên trái → nút nằm trong mép.
// Điện thoại (dưới sm) khung phủ kín màn hình nên ẩn, đóng bằng nút X.
// File GIỐNG HỆT ở các app ihns.vn, ketoan.ihns.vn, crm.ihns.vn, chamcong.ihns.vn, admin.globalconnecting.com.vn,
// admin-phongve.hanoisuntravel.com, customer.hanoisuntravel.com.
export function SlideOverClose({ onClose, disabled, inside }: { onClose: () => void; disabled?: boolean; inside?: boolean }) {
  return (
    <button type="button" onClick={onClose} disabled={disabled} aria-label="Đóng"
      className={`absolute top-1/2 z-30 hidden h-16 -translate-y-1/2 items-center justify-center border border-gray-200 bg-white text-gray-400 shadow-md transition-colors hover:bg-gray-50 hover:text-gray-600 disabled:opacity-40 sm:flex ${inside ? 'left-0 w-4 rounded-r-xl border-l-0' : '-left-8 w-8 rounded-l-xl border-r-0'}`}>
      <ChevronRight size={inside ? 13 : 15} />
    </button>
  )
}
