import { Router } from 'express';
import { asyncHandler, badRequest, notFound, parsePositiveInt } from '../errors.js';
import { t } from '../mappers.js';

export default function quizRouter(pool) {
  const r = Router();

  r.post('/quiz/:questionId/check', asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.questionId, 'question id');
    const { rows } = await pool.query(
      `SELECT options, correct_index, explanation_en, explanation_ar, option_explanations
         FROM quiz_questions WHERE id = $1`,
      [id],
    );
    if (!rows.length) throw notFound(`Question ${id} not found`);
    const q = rows[0];

    const choice = req.body?.choice;
    const nOptions = Array.isArray(q.options) ? q.options.length : 0;
    if (!Number.isInteger(choice) || choice < 0 || choice >= nOptions) {
      throw badRequest(`"choice" must be an integer between 0 and ${nOptions - 1}`, 'INVALID_CHOICE');
    }

    const correct = choice === q.correct_index;
    const chosen = Array.isArray(q.option_explanations) ? q.option_explanations[choice] : null;
    res.json({
      correct,
      correctIndex: q.correct_index,
      explanation: t(q, 'explanation'),
      chosenExplanation: correct ? null : (chosen ?? null),
    });
  }));

  return r;
}
