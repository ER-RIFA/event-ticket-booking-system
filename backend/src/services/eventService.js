
const HttpError = require('../utils/httpError');

function createEventService(db, now = () => new Date()) {
  const isPostgres = db.databaseType === 'postgres';

  function normalizeEvent(row) {
    if (!row) return row;

    return {
      ...row,
      id: Number(row.id),
      ticket_price: Number(row.ticket_price),
      seats_available: Number(row.seats_available),
    };
  }

  function validateFutureDate(startsAt) {
    if (new Date(startsAt).getTime() <= now().getTime()) {
      throw new HttpError(400, 'Event date must be in the future');
    }
  }

  function eventValues(data) {
    return [
      data.eventCode.trim().toUpperCase(),
      data.name.trim(),
      data.venue.trim(),
      data.category,
      data.startsAt,
      data.ticketPrice,
      data.seatsAvailable,
    ];
  }

  function isDuplicateError(error) {
    return (
      error.code === '23505' ||
      error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      String(error.message).includes('UNIQUE')
    );
  }

  if (!isPostgres) {
    const byId = db.prepare(
      'SELECT * FROM events WHERE id = ?'
    );

    const listEvents = db.prepare(`
      SELECT *
      FROM events
      WHERE starts_at > ?
      ORDER BY starts_at ASC
    `);

    const countConfirmedTickets = db.prepare(`
      SELECT COALESCE(SUM(tickets), 0) AS total
      FROM bookings
      WHERE event_id = ? AND status = 'CONFIRMED'
    `);

    const updateTransaction = db.transaction((id, data) => {
      const current = byId.get(id);

      if (!current) {
        throw new HttpError(404, 'Event not found');
      }

      const confirmedTickets = countConfirmedTickets.get(id).total;

      if (data.seatsAvailable < confirmedTickets) {
        throw new HttpError(
          409,
          `Available seats cannot be lower than confirmed bookings (${confirmedTickets})`
        );
      }

      validateFutureDate(data.startsAt);

      try {
        db.prepare(`
          UPDATE events
          SET
            event_code = ?,
            name = ?,
            venue = ?,
            category = ?,
            starts_at = ?,
            ticket_price = ?,
            seats_available = ?
          WHERE id = ?
        `).run(...eventValues(data), id);

        return byId.get(id);
      } catch (error) {
        if (isDuplicateError(error)) {
          throw new HttpError(409, 'Event code already exists');
        }
        throw error;
      }
    });

    return {
      list() {
        return listEvents.all(now().toISOString());
      },

      search(filters) {
        const clauses = ['starts_at > ?'];
        const values = [now().toISOString()];

        if (filters.q) {
          clauses.push(
            '(name LIKE ? OR venue LIKE ? OR category LIKE ?)'
          );

          const q = `%${filters.q}%`;
          values.push(q, q, q);
        }

        if (filters.category) {
          clauses.push('category = ?');
          values.push(filters.category);
        }

        if (filters.from) {
          clauses.push('starts_at >= ?');
          values.push(filters.from);
        }

        if (filters.to) {
          clauses.push('starts_at <= ?');
          values.push(filters.to);
        }

        if (filters.minPrice !== undefined) {
          clauses.push('ticket_price >= ?');
          values.push(filters.minPrice);
        }

        if (filters.maxPrice !== undefined) {
          clauses.push('ticket_price <= ?');
          values.push(filters.maxPrice);
        }

        return db.prepare(`
          SELECT *
          FROM events
          WHERE ${clauses.join(' AND ')}
          ORDER BY starts_at ASC
        `).all(...values);
      },

      create(data) {
        validateFutureDate(data.startsAt);

        try {
          const result = db.prepare(`
            INSERT INTO events (
              event_code,
              name,
              venue,
              category,
              starts_at,
              ticket_price,
              seats_available
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(...eventValues(data));

          return byId.get(result.lastInsertRowid);
        } catch (error) {
          if (isDuplicateError(error)) {
            throw new HttpError(409, 'Event code already exists');
          }
          throw error;
        }
      },

      update(id, data) {
        return updateTransaction.immediate(id, data);
      },

      remove(id) {
        const current = byId.get(id);

        if (!current) {
          throw new HttpError(404, 'Event not found');
        }

        const count = db.prepare(`
          SELECT COUNT(*) AS count
          FROM bookings
          WHERE event_id = ?
        `).get(id).count;

        if (count) {
          throw new HttpError(
            409,
            'Events with booking history cannot be deleted'
          );
        }

        db.prepare('DELETE FROM events WHERE id = ?').run(id);

        return { message: 'Event deleted' };
      },

      addSeats(id, seats) {
        const result = db.prepare(`
          UPDATE events
          SET seats_available = seats_available + ?
          WHERE id = ?
        `).run(seats, id);

        if (!result.changes) {
          throw new HttpError(404, 'Event not found');
        }

        return byId.get(id);
      },
    };
  }

  // PostgreSQL implementation

  async function withTransaction(callback) {
    const client = await db.connect();

    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async function getById(client, id, lock = false) {
    const result = await client.query(
      `SELECT * FROM events WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
      [id]
    );

    return normalizeEvent(result.rows[0]);
  }

  return {
    async list() {
      const result = await db.query(`
        SELECT *
        FROM events
        WHERE starts_at > $1
        ORDER BY starts_at ASC
      `, [now()]);

      return result.rows.map(normalizeEvent);
    },

    async search(filters) {
      const clauses = ['starts_at > $1'];
      const values = [now()];

      function addFilter(clause, value) {
        values.push(value);
        clauses.push(clause.replace('?', `$${values.length}`));
      }

      if (filters.q) {
        values.push(`%${filters.q}%`);
        const p = `$${values.length}`;
        clauses.push(
          `(name ILIKE ${p} OR venue ILIKE ${p} OR category ILIKE ${p})`
        );
      }

      if (filters.category) {
        addFilter('category = ?', filters.category);
      }

      if (filters.from) {
        addFilter('starts_at >= ?', filters.from);
      }

      if (filters.to) {
        addFilter('starts_at <= ?', filters.to);
      }

      if (filters.minPrice !== undefined) {
        addFilter('ticket_price >= ?', filters.minPrice);
      }

      if (filters.maxPrice !== undefined) {
        addFilter('ticket_price <= ?', filters.maxPrice);
      }

      const result = await db.query(`
        SELECT *
        FROM events
        WHERE ${clauses.join(' AND ')}
        ORDER BY starts_at ASC
      `, values);

      return result.rows.map(normalizeEvent);
    },

    async create(data) {
      validateFutureDate(data.startsAt);

      try {
        const result = await db.query(`
          INSERT INTO events (
            event_code,
            name,
            venue,
            category,
            starts_at,
            ticket_price,
            seats_available
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING *
        `, eventValues(data));

        return normalizeEvent(result.rows[0]);
      } catch (error) {
        if (isDuplicateError(error)) {
          throw new HttpError(409, 'Event code already exists');
        }
        throw error;
      }
    },

    async update(id, data) {
      validateFutureDate(data.startsAt);

      try {
        return await withTransaction(async (client) => {
          const current = await getById(client, id, true);

          if (!current) {
            throw new HttpError(404, 'Event not found');
          }

          const countResult = await client.query(`
            SELECT COALESCE(SUM(tickets), 0) AS total
            FROM bookings
            WHERE event_id = $1 AND status = 'CONFIRMED'
          `, [id]);

          const confirmedTickets = Number(countResult.rows[0].total);

          if (data.seatsAvailable < confirmedTickets) {
            throw new HttpError(
              409,
              `Available seats cannot be lower than confirmed bookings (${confirmedTickets})`
            );
          }

          const result = await client.query(`
            UPDATE events
            SET
              event_code = $1,
              name = $2,
              venue = $3,
              category = $4,
              starts_at = $5,
              ticket_price = $6,
              seats_available = $7
            WHERE id = $8
            RETURNING *
          `, [...eventValues(data), id]);

          return normalizeEvent(result.rows[0]);
        });
      } catch (error) {
        if (isDuplicateError(error)) {
          throw new HttpError(409, 'Event code already exists');
        }
        throw error;
      }
    },

    async remove(id) {
      return withTransaction(async (client) => {
        const current = await getById(client, id, true);

        if (!current) {
          throw new HttpError(404, 'Event not found');
        }

        const countResult = await client.query(`
          SELECT COUNT(*) AS count
          FROM bookings
          WHERE event_id = $1
        `, [id]);

        if (Number(countResult.rows[0].count) > 0) {
          throw new HttpError(
            409,
            'Events with booking history cannot be deleted'
          );
        }

        await client.query(
          'DELETE FROM events WHERE id = $1',
          [id]
        );

        return { message: 'Event deleted' };
      });
    },

    async addSeats(id, seats) {
      const result = await db.query(`
        UPDATE events
        SET seats_available = seats_available + $1
        WHERE id = $2
        RETURNING *
      `, [seats, id]);

      if (!result.rowCount) {
        throw new HttpError(404, 'Event not found');
      }

      return normalizeEvent(result.rows[0]);
    },
  };
}

module.exports = { createEventService };
