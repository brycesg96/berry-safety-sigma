import { ReportDownloadButton } from './ReportDownloadButton';
import type { DownloadButtonProps } from './ReportDownloadButton';

export function ExcelDownloadButton(props: DownloadButtonProps) {
  return <ReportDownloadButton {...props} format="excel"/>;
}
