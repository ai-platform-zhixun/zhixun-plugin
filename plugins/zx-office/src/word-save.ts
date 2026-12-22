/** Only a bounded recovery message crosses into the Word UI. */
export function saveFailure(error:unknown){
  const detail=error instanceof Error?error.message:String(error??'')
  const retained='当前修改仍保留在编辑器中。'
  if(/\b(?:EBUSY|ETXTBSY|ERROR_SHARING_VIOLATION)\b|resource busy|being used by another process|占用/i.test(detail))
    return '文件被占用，保存失败。'+retained+'请关闭占用文件的程序后重试，或另存为副本。'
  if(/\b(?:EACCES|EPERM|EROFS)\b|permission denied|access denied|拒绝访问|只读/i.test(detail))
    return '当前位置没有写入权限，保存失败。'+retained+'请另存到有权限的位置。'
  if(/\b(?:ENOSPC|EDQUOT)\b|空间不足/i.test(detail))
    return '存储空间不足，保存失败。'+retained+'请释放空间后重试，或另存到其他位置。'
  return '保存失败。'+retained+'请核对文件和保存位置，或另存为副本。'
}

export const tocReminder='已保存。交付前请在 Word 中右键点击目录，选择“更新域”和“更新整个目录”，核对页码后保存。'
