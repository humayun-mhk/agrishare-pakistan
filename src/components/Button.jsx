import { Link } from 'react-router-dom'
export default function Button({ children, to, variant = 'primary', className = '', type = 'button', onClick, ...props }) { const classes = 'button button-' + variant + ' ' + className; return to ? <Link className={classes} to={to} {...props}>{children}</Link> : <button className={classes} type={type} onClick={onClick} {...props}>{children}</button> }
