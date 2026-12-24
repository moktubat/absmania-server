class BadRequest extends Error {
  status = 400;
}

// Only accepts real strings, so objects like {"$ne": ""} never reach a query
const text = (value, label, { max = 200, required = true } = {}) => {
  if (value === undefined || value === null || value === "") {
    if (required) throw new BadRequest(`${label} is required`);
    return "";
  }
  if (typeof value !== "string") throw new BadRequest(`${label} must be text`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new BadRequest(`${label} is required`);
  if (trimmed.length > max) {
    throw new BadRequest(`${label} must be ${max} characters or fewer`);
  }
  return trimmed;
};

const emailAddress = (value) => {
  const email = text(value, "Email", { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequest("A valid email is required");
  }
  return email;
};

const wholeNumber = (value, label, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new BadRequest(`${label} must be a whole number from ${min} to ${max}`);
  }
  return value;
};

const imageUrl = (value) => {
  const url = text(value, "Image", { max: 2000, required: false });
  if (url && !/^https?:\/\//i.test(url)) {
    throw new BadRequest("Image must be a web address");
  }
  return url;
};

// A real calendar day as YYYY-MM-DD that isn't in the future. One day of
// slack because the member's timezone can be ahead of the server's.
const pastDay = (value) => {
  const date = text(value, "Date", { max: 10 });
  const parsed = new Date(`${date}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new BadRequest("A valid date is required");
  }
  if (parsed.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    throw new BadRequest("The date can't be in the future");
  }
  return date;
};

module.exports = { BadRequest, text, emailAddress, wholeNumber, imageUrl, pastDay };
