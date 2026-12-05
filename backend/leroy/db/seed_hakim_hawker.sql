-- Test hawker account for Hakim's Western Grill (stall 5, which had no owner).
-- Log in at /hawker/login with hakim@hakimsgrill.sg (test account; only the bcrypt hash of its password is kept here, ask Leroy for the password).
-- Safe to run twice: the user is only added if the email is new, and the stall is only linked if it has no owner.
WITH owner AS (
  INSERT INTO users (role, display_name, email, password_hash)
  SELECT 'stall_owner', 'Hakim', 'hakim@hakimsgrill.sg', '$2b$10$VeL.oLny7l5tS2l90kD8..fsT7cJZFk822Kg/3o1sySwDNw7.lPS2'
  WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = 'hakim@hakimsgrill.sg')
  RETURNING user_id
)
UPDATE stalls
   SET owner_id = (SELECT user_id FROM owner)
 WHERE stall_id = 5 AND owner_id IS NULL AND EXISTS (SELECT 1 FROM owner);
