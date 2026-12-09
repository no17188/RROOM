export function formatPrice(amount, isInquiryOnly = false) {
  if (isInquiryOnly) return '문의바람';
  return `${Number(amount || 0).toLocaleString('ko-KR')}원`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_LABELS = {
  PENDING: '주문접수',
  PREPARING: '출고준비',
  COMPLETED: '출고완료',
  CANCELLED: '취소',
};
