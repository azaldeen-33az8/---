const KNOWN = {
  WRONG_LOGIN: 'errWrongLogin', BAD_LOGIN_FORM: 'errLoginForm', TOO_MANY_TRIES: 'errTooMany', DEVICE_BLOCKED: 'errDevice', BANNED: 'errBanned',
  NOT_BLOCKED: 'errNotBlocked', PASSWORD_SHORT: 'errPwShort', PASSWORD_SAME: 'errPwSame', PASSWORD_NAME: 'errPwName', WRONG_PASSWORD: 'errPwWrong',
  PASSWORD_MISMATCH: 'errPwMismatch', EXISTS: 'errExists', BAD_USERNAME: 'errUsername', EMPTY_FILE: 'errEmptyFile', BAD_FILE: 'errBadFile', NO_USERNAMES: 'errNoUsernames',
  QUESTION_LIMIT: 'errQuestionLimit', REPLY_LIMIT: 'errReplyLimit', QUESTION_CLOSED: 'errQuestionClosed', LECTURE_REQUIRED: 'errLecture', EMPTY_TEXT: 'errEmptyText', TEXT_LONG: 'errTextLong',
};

/** Message for an API error in the current language. */
export const errorText = (e, t) => (KNOWN[e?.code] ? t(KNOWN[e.code]) : e?.network ? t('errorNetwork') : t('errorTitle'));
