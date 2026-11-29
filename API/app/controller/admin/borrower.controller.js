const { db } = require('../../config/utill/helper');
const { logError } = require('../../config/utill/logErr');
const { upsertAuraUserForPerson } = require('./adminUsers.controller');

exports.getBorrower = async (req, res) => {
  try {
    const { search, status, include_guarantors } = req.query;
    const where = ['1=1'];
    const params = [];

    if (!include_guarantors) {
      where.push("COALESCE(lb.type, 'Customer') != 'Guarantor'");
    }
    if (status && status !== 'all') {
      where.push('lb.status = ?');
      params.push(status);
    }
    if (search) {
      where.push('(lb.code LIKE ? OR lb.first_name LIKE ? OR lb.last_name LIKE ? OR lb.phone LIKE ? OR lb.unique_no LIKE ?)');
      const pat = `%${search}%`;
      params.push(pat, pat, pat, pat, pat);
    }

    const [data] = await db.query(
      `SELECT lb.*,
              lut.name AS unique_type_name,
              lws.name AS working_status_name,
              u.username AS portal_username,
              u.active AS portal_active,
              u.status AS portal_status,
              (SELECT COUNT(*) FROM aura_loans l WHERE l.borrower_id = lb.id) AS total_loans,
              (SELECT COUNT(*) FROM aura_loans l WHERE l.borrower_id = lb.id AND l.status = 'active') AS active_loans,
              (SELECT COALESCE(SUM(l.principal_amount), 0) FROM aura_loans l WHERE l.borrower_id = lb.id AND l.status = 'active') AS active_principal
       FROM aura_loan_borrowers lb
       LEFT JOIN aura_loan_unique_types lut ON lut.id = lb.unique_type_id
       LEFT JOIN aura_loan_working_status lws ON lws.id = lb.working_status
       LEFT JOIN aura_users u ON u.id = lb.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY lb.id DESC`,
      params
    );

    res.json({ status: true, data: data || [] });
  } catch (err) {
    logError('borrower.controller.getBorrower', err, res);
  }
};

exports.addBorrower = async (req, res) => {
  try {
    const b = req.body;
    if (!b.first_name && !b.last_name) {
      return res.status(400).json({ status: false, message: 'First name or last name is required' });
    }

    let code = b.code;
    if (!code) {
      const [sRows] = await db.query('SELECT borrower_prefix FROM aura_settings LIMIT 1').catch(() => [[]]);
      const prefix = sRows?.[0]?.borrower_prefix || 'borrower';
      const [cntRows] = await db.query("SELECT COUNT(*) AS cnt FROM aura_loan_borrowers WHERE COALESCE(type, 'Customer') != 'Guarantor'");
      const nextNum = Number(cntRows?.[0]?.cnt || 0) + 1;
      code = `${prefix}/${String(nextNum).padStart(4, '0')}`;
    }

    let syncedUser = null;
    if (String(b.type || 'Customer') !== 'Guarantor') {
      syncedUser = await upsertAuraUserForPerson({
        username: b.username || code || b.phone,
        email: b.email,
        password: b.password || 'Aura@123',
        first_name: b.first_name || '',
        last_name: b.last_name || '',
        gender: b.gender || 'male',
        phone: b.phone || '',
        address: b.address || '',
        emp_code: code,
        unique_no: b.unique_no || '',
        unique_type_id: b.unique_type_id ? Number(b.unique_type_id) : 1,
        dob: b.dob || null,
        note: b.note || '',
        role: 'borrower',
        user_type: 'borrower',
        status: b.status || 'active',
        register_source: 'admin',
      });
    }

    const [ins] = await db.query(
      `INSERT INTO aura_loan_borrowers
       (user_id, application_id, unique_type_id, unique_no, code, type, first_name, last_name, gender, phone, email,
        dob, marital_status, working_status, province_name, district_name, commune_name, village_name,
        street_no, home_no, address, longitude, latitude, photo, note, relationship, created_by, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [
        syncedUser?.id || (b.user_id ? Number(b.user_id) : null),
        b.application_id ? Number(b.application_id) : null,
        b.unique_type_id ? Number(b.unique_type_id) : 1,
        b.unique_no || '',
        code,
        b.type || 'Customer',
        b.first_name || '',
        b.last_name || '',
        b.gender || 'male',
        b.phone || '',
        b.email || '',
        b.dob || null,
        b.marital_status || 'single',
        b.working_status ? String(b.working_status) : '',
        b.province_name || '',
        b.district_name || '',
        b.commune_name || '',
        b.village_name || '',
        b.street_no || '',
        b.home_no || '',
        b.address || '',
        b.longitude || '',
        b.latitude || '',
        b.photo || '',
        b.note || '',
        b.relationship || '',
        req.user?.id || 1,
        b.status || 'active',
      ]
    );

    const [[created]] = await db.query(
      `SELECT lb.*, u.username AS portal_username, u.active AS portal_active
       FROM aura_loan_borrowers lb
       LEFT JOIN aura_users u ON u.id = lb.user_id
       WHERE lb.id = ?`,
      [ins.insertId]
    );
    res.json({ status: true, message: 'Borrower & aura_users login account saved successfully', data: created });
  } catch (err) {
    logError('borrower.controller.addBorrower', err, res);
  }
};

exports.updateBorrower = async (req, res) => {
  try {
    const id = Number(req.params.id || req.body.id);
    if (!id) return res.status(400).json({ status: false, message: 'Borrower ID is required' });
    const b = req.body;

    await db.query(
      `UPDATE aura_loan_borrowers SET
         unique_type_id = COALESCE(?, unique_type_id),
         unique_no = COALESCE(?, unique_no),
         code = COALESCE(?, code),
         type = COALESCE(?, type),
         first_name = COALESCE(?, first_name),
         last_name = COALESCE(?, last_name),
         gender = COALESCE(?, gender),
         phone = COALESCE(?, phone),
         email = COALESCE(?, email),
         dob = CASE WHEN ? = '__KEEP__' THEN dob ELSE ? END,
         marital_status = COALESCE(?, marital_status),
         working_status = COALESCE(?, working_status),
         province_name = COALESCE(?, province_name),
         district_name = COALESCE(?, district_name),
         commune_name = COALESCE(?, commune_name),
         village_name = COALESCE(?, village_name),
         street_no = COALESCE(?, street_no),
         home_no = COALESCE(?, home_no),
         address = COALESCE(?, address),
         longitude = COALESCE(?, longitude),
         latitude = COALESCE(?, latitude),
         photo = COALESCE(?, photo),
         note = COALESCE(?, note),
         status = COALESCE(?, status)
       WHERE id = ?`,
      [
        b.unique_type_id !== undefined ? Number(b.unique_type_id) : null,
        b.unique_no ?? null,
        b.code ?? null,
        b.type ?? null,
        b.first_name ?? null,
        b.last_name ?? null,
        b.gender ?? null,
        b.phone ?? null,
        b.email ?? null,
        b.dob === undefined ? '__KEEP__' : 'SET',
        b.dob ? String(b.dob).slice(0, 10) : null,
        b.marital_status ?? null,
        b.working_status !== undefined ? String(b.working_status) : null,
        b.province_name ?? null,
        b.district_name ?? null,
        b.commune_name ?? null,
        b.village_name ?? null,
        b.street_no ?? null,
        b.home_no ?? null,
        b.address ?? null,
        b.longitude ?? null,
        b.latitude ?? null,
        b.photo ?? null,
        b.note ?? null,
        b.status ?? null,
        id,
      ]
    );

    const [[updatedBeforeSync]] = await db.query('SELECT * FROM aura_loan_borrowers WHERE id = ?', [id]);
    if (updatedBeforeSync && String(updatedBeforeSync.type || 'Customer') !== 'Guarantor') {
      const syncedUser = await upsertAuraUserForPerson({
        existingUserId: updatedBeforeSync.user_id || (b.user_id ? Number(b.user_id) : null),
        username: b.username || updatedBeforeSync.code,
        email: updatedBeforeSync.email,
        password: b.password || undefined,
        first_name: updatedBeforeSync.first_name,
        last_name: updatedBeforeSync.last_name,
        gender: updatedBeforeSync.gender,
        phone: updatedBeforeSync.phone,
        address: updatedBeforeSync.address,
        emp_code: updatedBeforeSync.code,
        unique_no: updatedBeforeSync.unique_no,
        unique_type_id: updatedBeforeSync.unique_type_id,
        dob: updatedBeforeSync.dob,
        note: updatedBeforeSync.note,
        role: 'borrower',
        user_type: 'borrower',
        status: updatedBeforeSync.status || 'active',
      });
      if (syncedUser?.id && !updatedBeforeSync.user_id) {
        await db.query('UPDATE aura_loan_borrowers SET user_id = ? WHERE id = ?', [syncedUser.id, id]);
      }
    }

    const [[updated]] = await db.query(
      `SELECT lb.*, u.username AS portal_username, u.active AS portal_active
       FROM aura_loan_borrowers lb
       LEFT JOIN aura_users u ON u.id = lb.user_id
       WHERE lb.id = ?`,
      [id]
    );
    res.json({ status: true, message: 'Borrower updated successfully', data: updated });
  } catch (err) {
    logError('borrower.controller.updateBorrower', err, res);
  }
};

exports.verifyBorrower = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const verified = req.body.verified === false ? 0 : 1;
    await db.query(
      'UPDATE aura_loan_borrowers SET verified = ?, verified_by = ?, verified_at = NOW(), status = ? WHERE id = ?',
      [verified, req.user?.id || 1, verified ? 'active' : 'pending', id]
    );
    res.json({ status: true, message: verified ? 'Borrower KYC verified' : 'Borrower verification revoked' });
  } catch (err) {
    logError('borrower.controller.verifyBorrower', err, res);
  }
};

exports.deleteBorrower = async (req, res) => {
  try {
    const id = Number(req.params.id || req.query.id || req.body?.id);
    if (!id) return res.status(400).json({ status: false, message: 'Borrower ID is required' });

    const [[loanCnt]] = await db.query('SELECT COUNT(*) AS cnt FROM aura_loans WHERE borrower_id = ?', [id]);
    if (Number(loanCnt?.cnt || 0) > 0) {
      return res.status(400).json({ status: false, message: 'Cannot delete borrower with existing loan history' });
    }
    await db.query('DELETE FROM aura_loan_borrowers WHERE id = ?', [id]);
    res.json({ status: true, message: 'Borrower deleted successfully' });
  } catch (err) {
    logError('borrower.controller.deleteBorrower', err, res);
  }
};

